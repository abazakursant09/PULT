import asyncio

from test_procurement225 import sample as conditions,register,overview,sqlite3,closing,sha256,json
from test_returns219 import MARKETS,history,read
from test_price226 import sample
from tasks.native_finance.buy226 import apply_prices
from tasks.native_finance.price226 import parse
from tasks.native_finance.summary_history import history_fields
from tasks.native_finance.xlsx import read_xlsx
from base64 import b64decode


def pricebook(new=105):
    return sample([['Альфа','0001','шт.',100,1],['Бета','0002','шт.',115,1],
                   ['Бета','0002','шт.',new,10],['Бета','0002','шт.',90,20],
                   ['Гамма','0003','шт.',115,1]])


def linked(m='wildberries',store='7100',sku='321'):
    entry=conditions(m,store,sku)
    entry['links']=[dict(market=m,store=store,sku=sku,unit='шт.',supplier=o['supplier'],article=f'{i:04}')
                    for i,o in enumerate(entry['offers'],1)]
    return entry


def seed226(path,owner,*,wb_reports=None):
    shops=[]
    for m,fixture in MARKETS.items():
        store='910703' if m=='yandex' else '7100'
        identity=(owner,m,m,store)
        key=sha256(json.dumps(identity).encode()).hexdigest()
        shops.append((m,'Учебный магазин',m,store))
        reports=wb_reports if m=='wildberries' and wb_reports is not None else fixture()
        files=reports+[pricebook()]
        v=read(m,files)
        history(str(path),identity,v,files)
        revision=overview(str(path),shops[-1:],owner)[0]['revision']
        entry=linked(m,store,v['returns219'][0]['sku'])
        entry.update(channel=key,revision=revision)
        if m=='ozon':
            entry['maxBps']=10000
        if m=='yandex':
            entry['links'].append(dict(entry['links'][0],sku='other'))
        with closing(sqlite3.connect(path)) as db,db:
            register(db,key,revision,[entry])
    return shops


def test_pricebook_replacement_keeps_history_revision(tmp_path):
    path = str(tmp_path / 'history.sqlite')
    identity = ('buyer', 'wildberries', 'wildberries', '7100')
    reports = MARKETS['wildberries']()
    for price in (105, 103):
        files = reports + [pricebook(price)]
        result = asyncio.run(history_fields(path, identity, read('wildberries', files), files))
        saved, = result['history']
        assert result['historyRevision'] == saved['revision']
    reopened = asyncio.run(history_fields(path, identity))
    assert 'historyRevision' not in reopened
    assert [row['revision'] for row in reopened['history']] == [result['historyRevision']]


def test_purchase(tmp_path):
    path=tmp_path/'buyer.sqlite'
    # A regenerated XLSX can have a different ZIP timestamp and thus revision.
    # Replace only the price list, keeping the confirmed report bytes intact.
    reports=MARKETS['wildberries']()
    shops=seed226(path,'buyer',wb_reports=reports)
    def plans():
        return {s['market']:s['purchase225'][0] for s in overview(str(path),shops,'buyer')}
    p=plans()
    assert 'hold' in p['yandex']
    assert p['ozon']['allocation']['cost']==194000
    w=p['wildberries']
    assert w['allocation']['cost']==237000,w['allocation']
    assert [(r['article'],r['impact']['delta']) for r in w['prices226'] if r.get('download')]==[('0002',5000),('0003',-1000)]
    for r in w['prices226']:
        if r.get('download'):
            sheet,=read_xlsx(b64decode(r['download']))
            assert any(cells.get(1)==r['article'] for _,cells in sheet.rows)
    assert not overview(str(path),shops,'other')
    files=reports+[pricebook(103)]
    history(str(path),('buyer','wildberries','wildberries','7100'),read('wildberries',files),files)
    assert plans()['wildberries']['allocation']['cost']==235000


def test_missing_and_duplicate():
    entry=linked()
    rows=parse(read_xlsx(pricebook()))
    over=[dict(r,price=11600) if r['supplier']=='Гамма' else r for r in rows]
    rejected=apply_prices(entry,over)
    assert rejected['allocation']['cost'] is None and not any(r.get('download') for r in rejected['prices226'])
    assert 'hold' in apply_prices(entry,rows+rows)
    assert 'hold' in apply_prices(entry,[dict(r,unit='кг') for r in rows])
    assert apply_prices(entry,rows)['allocation']==apply_prices(entry,rows[::-1])['allocation']


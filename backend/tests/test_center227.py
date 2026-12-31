from base64 import b64decode
from test_buy226 import (MARKETS,read,history,overview,register,closing,sqlite3,json,sha256,sample,linked,read_xlsx)
from tasks.native_finance.links227 import save
from tasks.native_finance.center227 import configure


def seed227(path,owner,budget=300000,conflict=False):
    shops=[]
    channels=[]
    for m,fixture in MARKETS.items():
        store='910703' if m=='yandex' else '7100'
        identity=(owner,m,m,store)
        key=sha256(json.dumps(identity).encode()).hexdigest()
        channels.append(key)
        shops.append((m,'Учебный магазин',m,store))
        files=fixture()+[sample([['Бета','0002','шт.',110,1],
                               ['Бета','0002','шт.',91 if conflict and m=='ozon' else 90,20],
                               ['Бета','0004','шт.',80,1],['Гамма','0007','шт.',60,1]])]
        v=read(m,files)
        history(str(path),identity,v,files)
        revision=overview(str(path),shops[-1:],owner)[0]['revision']
        items=[(v['returns219'][0]['sku'],'Базовая модель','Бета','0002',
                {'wildberries':10,'ozon':6,'yandex':4}[m],10)]
        if m=='ozon':
            items.append(('O-404','Модель М','Бета','0004',5,5))
        if m=='yandex':
            items.append(('Y-707','Модель L','Гамма','0007',10,10))
        entries=[]
        links=[]
        for sku,product,name,article,qty,lot in items:
            e=linked(m,store,sku)
            offer=next(o for o in e['offers'] if o['supplier']==name)
            offer.update(qty=lot,packing=lot*200)
            link=dict(market=m,store=store,sku=sku,product=product,unit='шт.',
                      supplier=name,article=article,confirmed=True)
            links.append(link)
            entries.append(dict(e,channel=key,revision=revision,cycle='Учебный цикл',maxBps=10000,
                                offers=[offer],links=[link],demand=qty))
        with closing(sqlite3.connect(path)) as db,db:
            save(db,key,links)
            register(db,key,revision,entries)
    with closing(sqlite3.connect(path)) as db,db:
        configure(db,owner,'Учебный цикл',budget,{
            'Бета':dict(minimum=100000,free=220000,freight=12000),
            'Гамма':dict(minimum=50000,free=None,freight=5000)},channels)
    return shops


def test_joint(tmp_path):
    path=tmp_path/'shop.sqlite'
    shops=seed227(path,'demo')
    rows=overview(str(path),shops,'demo')
    assert not any('purchase225' in s for s in rows)
    p,=[s['center227'] for s in rows if 'center227' in s]
    assert p['cost']==292000 and p['gain']==233000,p
    assert [r['qty'] for r in p['needs']]==[20,5,10]
    a,b=p['orders']
    assert a['shipping']==0 and b['shipping']==5000 and len(a['lines'])==2
    sheet,=read_xlsx(b64decode(a['download']))
    assert [c[1] for n,c in sheet.rows if n in (4,5)]==['0002','0004']
    assert not overview(str(path),shops,'foreign')
    assert any('hold' in r.get('center227',{}) for r in overview(str(path),shops[:1],'demo'))


def test_budget(tmp_path):
    for conflict in [False,True]:
        path=tmp_path/f'low{conflict}.sqlite'
        shops=seed227(path,'demo',250000,conflict)
        p,=[s['center227'] for s in overview(str(path),shops,'demo') if 'center227' in s]
        if conflict:
            assert 'hold' in p
        else:
            assert p['cost']==225000 and len(p['orders'])==1,p


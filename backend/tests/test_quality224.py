from copy import deepcopy
from test_follow223 import seed223,closing,sqlite3,json,sha256,overview,register,proof,MARKETS,read
from tasks.native_finance.returns219 import lookup,project
from tasks.native_finance.quality224 import quality


def record(sku,orders,old=False):
    label='Т-00' if old else 'Т-01'
    return dict(supplier='Учебная фабрика',batch=label,sku=sku,orders=orders,closed=True,
                method='Сплошной осмотр',inspected=100,defects=8 if old else 4,
                receipt='Накладная '+label,act='Акт '+label,
                loss=80000 if old else 50000,received=0 if old else 10000,
                lossRef='Ведомость потерь '+label,paymentRef='Сверка выплат '+label,
                eligible=35000,contract='Приложение 3',responsible='Учебная фабрика',
                expense=5000,expenseRef='Контроль партии',scenarioRef='Смета на 100 шт.',
                options=[dict(name=n,saved=s,cost=c) for n,s,c in [
                    ('Проверка',25000,5000),('Переупаковка',18000,9000),('Смена поставщика',35000,30000)]])


def seed224(path,owner):
    shops=seed223(path,owner)
    key=sha256(json.dumps((owner,'wildberries','wildberries','7100')).encode()).hexdigest()
    with closing(sqlite3.connect(path)) as db,db:
        records=lookup(db,key)
        for pair,old in [(records[:2],True),(records[2:],False)]:
            q=record(pair[0]['sku'],[p['order'] for p in pair],old)
            for p in pair:
                p['facts223'].update(batch=q['batch'],quality224=q)
        register(db,key,records)
    return shops


def test_two_batches(tmp_path):
    db=tmp_path/'local.sqlite'
    shops=seed224(db,'demo')
    results={s['market']:s['returns219']['prevention'][0]['quality'] for s in overview(str(db),shops,'demo')}
    assert results['ozon'] is None and results['yandex'] is None
    w=results['wildberries']
    assert w['signal'] and w['comparison'],w
    item,=w['cards']
    assert (item['point'],item['loss'],item['effect'],item['claim'])==(10000,40000,35000,25000),item
    assert item['choice']['net']==20000 and item['choice']['name']=='Проверка'
    assert not overview(str(db),shops,'other')


def test_each_market():
    for m,sample in MARKETS.items():
        store='910703' if m=='yandex' else '7100'
        row=read(m,sample())['returns219'][0]
        p=proof(row,'local',m,store)
        q=record(row['sku'],[row['order']])
        p['facts223']=dict(ref='Акт',batch=q['batch'],quality224=q)
        def view(proofs):
            return project([row],proofs,m,store)['prevention'][0]['quality']
        assert view([p])['cards'][0]['point']==10000
        assert view([p,p]) is None and view([dict(p,store='other')]) is None
        for invalid in [dict(closed=False),dict(batch='другая'),dict(orders=[]),dict(supplier=''),dict(defects=101)]:
            bad=deepcopy(p)
            bad['facts223']['quality224'].update(invalid)
            assert view([bad]) is None
        q.update(responsible='Другой',options=[])
        card=view([p])['cards'][0]
        assert 'claim' not in card and 'choice' not in card and 'effect' not in card


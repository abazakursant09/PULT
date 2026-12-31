from test_follow223 import seed223,closing,sqlite3,json,sha256,overview
from tasks.native_finance.procurement225 import plan,register,load


def sample(m='wildberries',store='7100',sku='321'):
    scope=dict(market=m,store=store,unit='шт.',sku=sku)
    offers=[dict(**scope,supplier=name,qty=10,price=price,defects=bad,freight=delivery,
                 packing=2000,ref='КП '+str(i),riskRef='Оценка '+str(i),available=2)
            for i,(name,price,bad,delivery) in enumerate([
                ('Альфа',10000,2,10000),('Бета',11000,0,5000),('Гамма',11400,0,8000)],1)]
    history=[dict(o,batch=str(i),act='Акт '+str(i),closed=True,credit=8000 if i==1 else 0)
             for i,o in enumerate(offers,1)]
    return dict(**scope,offers=offers,history=history,source='Учебные предложения',demand=20,
                budget=250000,maxBps=5000,net=15000,target=2500)


def seed225(path,owner):
    shops=seed223(path,owner)
    saved=overview(str(path),shops,owner)
    with closing(sqlite3.connect(path)) as db,db:
        for shop in saved:
            m=shop['market']
            store='910703' if m=='yandex' else '7100'
            key=sha256(json.dumps((owner,m,m,store)).encode()).hexdigest()
            revision=shop['revision']
            entry=sample(m,store,shop['returns219']['items'][0]['sku'])
            entry.update(channel=key,revision=revision)
            if m=='ozon':
                entry['budget']=240999
            if m=='yandex':
                entry['offers'][0].pop('riskRef')
            register(db,key,revision,[entry])
            assert not load(db,key,'other',m,store)
            assert not load(db,key,revision,m,'other')
    return shops


def test_dashboard(tmp_path):
    db=tmp_path/'p.sqlite'
    shops=seed225(db,'local')
    by={s['market']:s['purchase225'][0] for s in overview(str(db),shops,'local')}
    assert by['wildberries']['allocation']['cost']==241000
    assert by['ozon']['allocation']['cost'] is None
    assert by['ozon']['allocation']['shortfall']==1
    assert 'hold' in by['yandex']
    assert not overview(str(db),shops,'other')


def test_numbers():
    p=plan(sample())
    assert p['history'][1]['unit']==12400
    assert p['history'][2]['unit']==13000
    assert p['comparison']['winner']=='Бета' and p['comparison']['saving']==700
    a,b,c=p['quotes']
    assert [r['unit'] for r in [a,b,c]]==[14000,11700,12400]
    assert a['cap']==8800 and a['discount']==dict(unit=1200,bps=1200,total=12000)
    assert p['allocation']['lots']=={'Бета':1,'Гамма':1}
    assert plan(dict(sample(),maxBps=10000))['allocation']['cost']==234000
    assert plan(dict(sample(),target=3301))['allocation']['cost'] is None
    assert plan(dict(sample(),demand=19,maxBps=6000))['allocation']['cost'] is None


def test_conflict():
    for k,v in [('store','foreign'),('sku','other'),('unit','пара'),('price',None),('defects',None)]:
        e=sample()
        e['offers'][0][k]=v
        assert 'hold' in plan(e)
    e=sample()
    e['history'].append(e['history'][0].copy())
    assert plan(e)['history']==plan(sample())['history']
    e['history'][-1]['price']+=1
    assert 'hold' in plan(e)


import json
import sqlite3
from hashlib import sha256
from test_planning210 import scenario
from tasks.native_finance.owner_pulse import overview
from tasks.native_finance.planning210 import replace_events
from tasks.native_finance.risk211 import forecast, alternatives


def sample(path,owner='demo',market='ozon'):
    scenario(path,owner)
    store='910703' if market=='yandex' else '7100'
    key=sha256(json.dumps((owner,market,market,store)).encode()).hexdigest()
    with sqlite3.connect(path) as db:
        data=json.loads(db.execute('SELECT payload FROM last_checks WHERE channel=?',(key,)).fetchone()[0])
        item=data['signals']['portfolio']['items'][0]
        item.update(stock=2,balance=2,incoming=6,revenue=84000)
        period=data['periods'][0]
        data['itemAudit']=dict(owner=dict(period=period,covered=True,shared=0,gaps=[]),notes=[],
            items=[dict(sku='A',period=period,qty=7,amount=84000,delivery=0,fees={},limited=False,refs=[])])
        db.execute('UPDATE last_checks SET payload=? WHERE channel=?',(json.dumps(data),key))
        db.execute('CREATE TABLE seller_memory(channel TEXT PRIMARY KEY,payload TEXT)')
        memory=dict(version=1,prices=[dict(sku='A',price='100',unit='шт',pack='1',period=period,revision='2')],
                    journal=[],expenses={period:dict(values=['0','0'],complete=True,revision='2')})
        db.execute('INSERT INTO seller_memory VALUES(?,?)',(key,json.dumps(memory)))
        lot=dict(market=market,store=store,sku='A',asof='2026-10-21',complete=False,batch='pending',qty=6,
                 promised='2026-10-25',eta='2026-10-29',fast='2026-10-25',fee=3000)
        replace_events(db,key,market,store,[lot])
    return overview(str(path),[(market,'demo',market,store)],owner)[0]['calendar210']['risks']['A']


def test_three(tmp_path):
    for market in ('ozon','wildberries','yandex'):
        result=sample(tmp_path/(market+'.sqlite'),market=market)
        assert result['delay']==4 and result['units']==5 and result['loss']==10000,result
        assert result['first']=='2026-10-24' and result['span']==5
        assert result['express']['saved']==4 and result['express']['net']==5000
        link=dict(confirmed=True,asof='2026-10-21',target='A',donor='B',extra=4,donorGain=300,eta='2026-10-24',fee=1000)
        assert alternatives(3000,[('A',result,link)])==dict(chosen=['move:A'],spent=1000,net=5800)
        assert alternatives(3000,[('A',result,dict(link,confirmed=False))])['chosen']==['fast:A']
        assert alternatives(999,[('A',result,link)])['spent']==0


def test_missing_and_replacement():
    end='2026-10-21'
    item=dict(incoming=6,stock=2,days=7,sold=7,buy208=dict(needed=30,gain=None))
    lot=dict(batch='1',complete=False,asof=end,qty=6,eta='2026-10-29')
    r=forecast(item,end,[lot,lot])
    assert r['units']==5 and r['loss'] is None
    assert 'units' not in forecast(item,end,[lot,dict(lot,eta='2026-10-23')])
    assert forecast(item,end,[dict(lot,eta='2026-10-23')])['units']==0
    assert 'units' not in forecast(item,end,[dict(lot,asof='2026-10-19')])


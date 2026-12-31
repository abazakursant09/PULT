import json
import sqlite3
from hashlib import sha256
from tasks.native_finance.planning210 import replace_events
from tasks.native_finance.owner_pulse import overview
from tasks.native_finance.demand209 import remember
from tasks.native_finance.journal209 import journal
from tasks.native_finance.inventory202 import combine


def scenario(path,owner='demo'):
    shops=[]
    with sqlite3.connect(path) as db:
        db.execute('CREATE TABLE last_checks(channel TEXT PRIMARY KEY, payload TEXT)')
        for market,lag in [('wildberries',3),('ozon',5),('yandex',4)]:
            store='7100' if market!='yandex' else '910703'
            shops.append((market,'Учебный магазин',market,store))
            key=sha256(json.dumps((owner,market,market,store)).encode()).hexdigest()
            for i in range(3):
                start=f'2026-10-{i*7+1:02}'
                end=f'2026-10-{i*7+7:02}'
                item=dict(market=market,sku='A',availableDays=7,sold=7,stock=10,incoming=0,
                          days=7,horizon=30,extra=0,cost=None,balance=10,weekly=None,revenue=50000)
                report=dict(start=start,end=end,items=[item],status='ok',refs=[],profitLines=[])
                remember(db,key,str(i),report)
            db.execute('INSERT INTO last_checks VALUES(?,?)',(key,json.dumps(dict(
                revision='2',periods=[start+'/'+end],signals={'portfolio':report},insights={}))))
            link=dict(market=market,store=store,sku='A')
            events=[dict(link,batch=str(k),ordered=f'2026-09-{k:02}',available=f'2026-09-{k+lag:02}',complete=True)
                    for k in (1,10)]
            replace_events(db,key,market,store,events)
            plan=dict(link,batch='paid',start='2026-09-01',end='2026-09-30',qty=2,gain=1200)
            journal(db,key,plan,[dict(plan,complete=True,revision='r1',net=2100)])
    return overview(str(path),shops,owner)


def test_end_to_end(tmp_path):
    views=scenario(tmp_path/'pilot.sqlite')
    assert len(views)==3
    for v in views:
        cal=v['calendar210']
        t=cal['timing']['A']
        assert t['order']=='2026-10-'+str(31-t['lead']) and t['arrival']=='2026-10-31',t
        assert t['count']==2
        assert cal['results'][0]['variance']==-300


def test_stock_repeat():
    row=dict(sku='A',date='2026-01-01',available=10,warehouse='X',ref='1')
    assert len(combine([(b'a',[row]),(b'b',[dict(row,ref='2')])],row['date'],{b'a':1,b'b':2}))==1


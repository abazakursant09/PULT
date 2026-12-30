import sqlite3
from contextlib import closing
from hashlib import sha256
import pytest
from test_receipt216 import example, scenario, overview, save, LAYOUT, FORMS
from tasks.native_finance.intake217 import intake
from tasks.native_finance.journal217 import replace
from tasks.native_finance.receipt216 import report
from tasks.native_finance.recovery217 import evaluate,attach


def setup217(path,owner,market='wildberries'):
    scenario(path,owner)
    key,plan,raw,meta,registry=example(market,owner,amount=2)
    plan.update(basis217=dict(cost=12555,costRef='cost:1',dispatched=5,dispatchRef='sent:2',
                              margin=4000,gap=2,demandRef='gap:2'))
    def event(i,kind,amount,**extra):
        return dict(market=market,store=plan['store'],sku='321',batch='7215',id=i,
                    kind=kind,amount=amount,ref='Строка '+i,**extra)
    pay=event('1','payment',15001)
    items=[event('2','reversal',2501,parent='1'),pay,event('3','return',1),pay.copy()]
    with closing(sqlite3.connect(path)) as db, db:
        assert save(db,key,plan)
        replace(db,key,plan,items)
    def receive(files):
        with closing(sqlite3.connect(path)) as db, db:
            intake(db,key,plan,files,registry,{meta['sha256']:meta},{meta['form']:LAYOUT})
            rows=report(db,key,market,plan['store'])
            attach(db,key,market,plan['store'],rows)
            return rows[0]
    return raw,receive,key,plan,items


@pytest.mark.parametrize('market',FORMS)
def test_recovery(tmp_path,market):
    path=tmp_path/'test.sqlite'
    raw,receive,key,plan,events=setup217(path,'demo',market)
    row=receive([raw,raw])
    c=row['recovery217']
    assert (c['missing'],c['value'],c['restored'],c['paid'],c['outstanding'],c['potential'])==(3,37665,1,12500,12610,8000),c
    assert '7215' in c['draft'] and '126,10' not in c['draft'] and '80,00' not in c['draft']
    shops=[(market,'name',market,plan['store'])]
    saved,=overview(str(path),shops,'demo')
    assert saved['receipts216'][0]['recovery217']==c
    assert not overview(str(path),shops,'other')
    assert receive([b'bad'])['recovery217'] is None
    assert receive([raw])['recovery217']==c
    closed=events+[dict(events[1],id='4',amount=12610,ref='4')]
    with closing(sqlite3.connect(path)) as db, db:
        replace(db,key,plan,closed)
    latest=receive([raw])['recovery217']
    assert latest['state']=='closed' and latest['draft'] is None and latest['outstanding']==0
    assert evaluate(plan,row,closed+[dict(events[2],id='5')])['state']=='hold'
    assert evaluate(plan,row,events+[dict(events[1],amount=1)])['state']=='hold'
    assert evaluate(plan,row,None)['state']=='hold'
    assert evaluate(plan,dict(row,received=5,status='complete'),[]) is None
    assert evaluate(dict(plan,basis217=dict(dispatched=5,dispatchRef='ref')),row,events)['state']=='hold'
    assert evaluate(plan,row,[dict(events[1],batch='another')])['state']=='hold'
    assert evaluate(plan,dict(row,packed=2),events)['state']=='hold'

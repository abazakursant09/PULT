from contextlib import closing
from hashlib import sha256
import json
import sqlite3
import pytest
from test_selfservice import read
from test_signals201 import history,overview
from test_wb219 import sample219 as wb
from test_ym219 import sample219 as ym
from test_ozon219 import sample219 as oz
from tasks.native_finance.returns219 import register,project

MARKETS={'wildberries':wb,'ozon':oz,'yandex':ym}


def proof(row,channel,market,store):
    payment=dict(id='PAY1',ref='Компенсация · 8',kind='payment',amount=4500)
    undo=dict(id='REV1',ref='Сторно · 9',kind='reversal',parent='PAY1',amount=1005)
    return dict(channel=channel,market=market,store=store,sku=row['sku'],order=row['order'],
                address=row['address'],complete=True,qty=row['qty'] or 1,unitCost=12005,
                costRef='Себестоимость на дату продажи',receiptRef='Склад · 11',paymentRef='Выплаты · 8–9',
                events=[undo,payment,payment.copy()],logisticsRef='Доставка · 4–5',
                logistics=dict(forward=4025,reverse=1510,other=0,credit=300))


def seed219(path,owner):
    shops=[]
    for m,sample in MARKETS.items():
        docs=sample()
        store='910703' if m=='yandex' else '7100'
        identity=(owner,m,m,store)
        key=sha256(json.dumps(identity).encode()).hexdigest()
        shops.append((m,'Учебный магазин',m,store))
        view=read(m,docs)
        history(str(path),identity,view,docs)
        rows=view['returns219']
        if m=='wildberries':
            record=proof(rows[0],key,m,store)
            closed=dict(proof(rows[1],key,m,store),events=[dict(id='R2',ref='Склад · 12',kind='restock',amount=1)])
            with closing(sqlite3.connect(path)) as db,db:
                register(db,key,[record,closed])
    return shops


def test_saved(tmp_path):
    path=tmp_path/'returns.sqlite'
    shops=seed219(path,'demo')
    by_market={s['market']:s['returns219']['items'] for s in overview(str(path),shops,'demo')}
    assert set(by_market)==set(MARKETS)
    first,second=by_market['wildberries']
    assert first['paid']==3495 and first['outstanding']==8510
    assert first['fees']['net']==5235 and first['amount']==20025
    assert second['status']=='closed'
    for m in ('ozon','yandex'):
        assert by_market[m] and all(x['outstanding'] is None for x in by_market[m])
    assert not overview(str(path),shops,'other')


@pytest.mark.parametrize('market',MARKETS)
def test_admitted(market):
    docs=MARKETS[market]()
    rows=read(market,docs)['returns219']
    assert rows and all(r.get('address') for r in rows)
    assert read(market,docs+[docs[0]])['returns219']==rows
    store='910703' if market=='yandex' else '7100'
    p=proof(rows[0],'demo',market,store)
    def one(entry):
        return project(rows[:1],[entry],market,store)['items'][0]
    assert one(p)['status']=='open'
    for edits in [dict(address='changed'),dict(store='other'),dict(complete=False),dict(paymentRef=None),dict(sku='wrong')]:
        assert one(dict(p,**edits))['outstanding'] is None
    assert one(dict(p,events=p['events']+[dict(p['events'][1],amount=5500)]))['status']=='hold'
    assert one(dict(p,logisticsRef=None))['fees']['net'] is None


def test_no_shared_compensation():
    rows=read('wildberries',wb())['returns219']
    proofs=[proof(row,'demo','wildberries','7100') for row in rows]
    assert all(x['status']=='hold' for x in project(rows,proofs,'wildberries','7100')['items'])

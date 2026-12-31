import json
import sqlite3
from contextlib import closing
from hashlib import sha256
from test_returns219 import MARKETS, proof, read, history, overview, register, project
from test_native_finance_sku_fixtures import book
from test_ozon221 import SHOP, HEAD, ROW


def seed222(path,owner):
    shops=[]
    for market,sample in MARKETS.items():
        store='910703' if market=='yandex' else '7100'
        identity=(owner,market,market,store)
        docs=sample(sold=20,cause='Не подошёл размер') if market=='wildberries' else sample()
        if market=='ozon':
            docs.append(book([SHOP,HEAD+['Тип возврата','Причина возврата'],
                              ROW+['Клиентский возврат','Не подошёл размер']]))
        view=read(market,docs)
        history(str(path),identity,view,docs)
        shops.append((market,'Учебный магазин',market,store))
        if market=='wildberries':
            key=sha256(json.dumps(identity).encode()).hexdigest()
            a,b=view['returns219']
            p=proof(a,key,market,store)
            p['basis222']=dict(comparable=True,addresses=[a['address'],b['address']],
                               source='Учебная сверка продаж: 40 шт. в каждом периоде',
                               sold=40,baseSold=40,baseReturned=1,excludesReturns=True,before=15000)
            q=dict(proof(b,key,market,store),events=[dict(id='R2',ref='Склад · 12',kind='restock',amount=1)],
                   logisticsRef='Доставка · 18',receiptRef='Склад · 12',
                   logistics=dict(forward=1000,reverse=1000,credit=0,other=0))
            with closing(sqlite3.connect(path)) as db,db:
                register(db,key,[p,q])
    return shops


def test_saved(tmp_path):
    path=tmp_path/'local.sqlite'
    shops=seed222(path,'user')
    results={s['market']:s['returns219']['prevention'][0] for s in overview(str(path),shops,'user')}
    w=results['wildberries']
    assert w['count']==2 and w['top']=='Не подошёл размер'
    assert w['total']==15745 and w['after']==-745 and w['turned'],w
    assert w['alert'] and w['bps']==500 and w['baseBps']==250 and w['net']==1105
    assert results['ozon']['top'] and results['ozon']['count']==1,results['ozon']
    for m in ('ozon','yandex'):
        assert all(results[m][k] is None for k in ('total','net','after'))
    assert results['ozon']['bps']==3333 and results['yandex']['bps'] is None
    assert not overview(str(path),shops,'foreign')


def test_duplicate():
    row=read('ozon',MARKETS['ozon']())['returns219'][0]
    r,=project([row,row],[],'ozon','7100')['prevention']
    assert r['blocked'] and r['net'] is None and r['cases'] is None


def test_wrong_sales():
    rows=read('wildberries',MARKETS['wildberries']())['returns219']
    assert rows[0]['salesCheck']==4
    p=proof(rows[0],'test','wildberries','7100')
    p['basis222']=dict(comparable=True,addresses=[r['address'] for r in rows],
                       source='test',sold=40,baseSold=40,baseReturned=0)
    result,=project(rows,[p],'wildberries','7100')['prevention']
    assert result['bps'] is None and result['after'] is None


import sqlite3
from contextlib import closing
from tasks.native_finance.ledger221 import compare
from tasks.native_finance.returns219 import project
from tasks.native_finance.reconcile220 import attach
from test_reconcile220 import bundle,read
from test_native_finance_sku_fixtures import book
from test_reconcile220 import history


def seed221(path,owner):
    import test_wb221 as wb, test_ozon221 as oz, test_ym221 as ym
    for market,extra in [('wildberries',[wb.HEADER,wb.ROW]),('ozon',[oz.SHOP,oz.HEAD,oz.ROW]),
                         ('yandex',[['Движение товара'],ym.HEADER,ym.ROW])]:
        store,docs,_,_=bundle(market)
        files=docs+[book(extra)]
        history(str(path),(owner,market,market,store),read(market,files),files)


def test_history():
    store,docs,row,stock=bundle('wildberries')
    closed=read('wildberries',docs+[stock])['returns219'][0]
    with closing(sqlite3.connect(':memory:')) as db:
        compare(db,'A',['2026-09'],[closed])
        new=dict(row,address='new:1:1',amount=row['amount']+1)
        assert not compare(db,'B',['2026-10'],[new])[0].get('historyHold')
        rows=compare(db,'A',['2026-10'],[new])
        item,=project(rows,[],'wildberries',store)['items']
        assert item['status']=='hold' and item['outstanding'] is None and item['draft']
        assert compare(db,'A',['2026-10'],[row])[0].get('historyHold') is None


def test_cancel_without_parent():
    store,docs,row,_=bundle('wildberries')
    events=[dict(order=row['order'],sku=row['sku'],kind=k,id=str(i),value=v,ref=str(i))
            for i,(k,v) in enumerate([('payment',2000),('reversal',500)])]
    attach([row],{b'book':events},{b'book':1})
    item,=project([row],[],'wildberries',store)['items']
    assert item['status']=='hold' and item['paid'] is None


def test_tracking_not_stock():
    store,docs,row,stock=bundle('ozon')
    raw=book([['ID магазина',store],
              ['Номер отправления','Дата статуса','Дата возврата или отмены','SKU','Количество товаров','Статус','Тип возврата'],
              [row['order'],'01.12.2026','30.11.2026',row['sku'],1,'Готов к получению','Клиентский возврат']])
    for file,expected in [(stock,'closed'),(raw,'review')]:
        view=read('ozon',docs+[file])
        item,=project(view['returns219'],[],'ozon',store)['items']
        assert item['status']==expected and item['amount']==row['amount']
        assert item['firstCheck']


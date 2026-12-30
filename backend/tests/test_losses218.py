from hashlib import sha256
import sqlite3
from contextlib import closing
import pytest
from test_ozon218 import sample218 as ozon
from test_ym218 import sample218 as promo
from test_native_finance_sku_basis_ym import _pay,_event
from test_native_finance_wb_expense_coverage import summary,detail,DOCS
from test_native_finance_sku_fixtures import book
from test_selfservice import read
from test_signals201 import overview,history
from test_receipt216 import example,save
from tasks.native_finance.xlsx import read_xlsx
from tasks.native_finance.receipt216 import record
from tasks.native_finance.journal217 import replace
from tasks.native_finance.losses218 import reconcile


def wb():
    rows=[[float(v) if type(v).__name__=='Decimal' else v for v in
           [r.get(i) for i in range(1,17)]] for _,r in read_xlsx(detail(*DOCS[0]))[0].rows]
    rows[-1][8:13]=[321,'',-12.34,'Компенсация ущерба','credit-901']
    return [summary(DOCS[:1]),book(rows)]


def ym():
    return [_pay([_event('tx1','-4.25',kind='Удержание',source='Компенсация расходов покупателя при возврате брака')],'-4.25')]


def seed218(path,owner,market,docs,registered=False):
    key,p,*_=example(market,owner)
    identity=(owner,market,market,p['store'])
    if registered:
        links=[dict(address=sha256(docs[0]).hexdigest()+':1:'+str(n),id=str(n),kind=k,
                    parent='6' if n==7 else None,proof='synthetic-act')
               for n,k in [(6,'payment'),(7,'reversal')]]
        p.update(sku='001',start='2026-04-01',deadline='2026-04-10',end='2026-04-30',
                 basis217=dict(cost=1000,costRef='supplier'),lossLinks218=links)
        with closing(sqlite3.connect(path)) as db,db:
            assert save(db,key,p)
            replace(db,key,p,[])
            record(db,key,p,[dict(market=market,store=p['store'],sku=p['sku'],batch=p['batch'],
                                  day='2026-04-08',qty=4,packed=5,ref='Акт · строка 2',doc='A',line=2,final=True)])
    history(str(path),identity,read(market,docs),docs)
    return (market,'Учебный магазин',market,p['store'])


@pytest.mark.parametrize('m,files',[('ozon',ozon),('wildberries',wb),('yandex',ym)])
def test_admitted(tmp_path,m,files):
    docs=files()
    view=read(m,docs)
    a=view['losses218']
    assert a['total'] is None and a['items']
    assert all(i['status']=='review' for i in a['items'])
    assert read(m,docs+[docs[0]])['losses218']==a
    path=tmp_path/'s.sqlite'
    shop=seed218(path,'demo',m,docs)
    assert overview(str(path),[shop],'demo')[0]['losses218']['items']==a['items']
    assert not overview(str(path),[shop],'other')


def test_linked(tmp_path):
    path=tmp_path/'s.sqlite'
    docs=ozon()
    shop=seed218(path,'demo','ozon',docs,True)
    view,=overview(str(path),[shop],'demo')
    assert view['receipts216'][0]['recovery217']['outstanding']==480
    assert len(view['losses218']['items'])==1
    from test_ozon218 import _sample
    seed218(path,'demo','ozon',[_sample([['Продажи','Выручка',101,'001'],['Компенсации','Компенсация',7,'001']],108)])
    updated,=overview(str(path),[shop],'demo')
    assert updated['receipts216'][0]['recovery217']['state']=='hold'


def test_cases():
    assert not read('yandex',promo()).get('losses218')
    loss=dict(kind='loss',amount=3000,id='l',case='l',sku='A',parent=None,ref='1',label='Утрата')
    pay=dict(loss,kind='payment',amount=2500,id='p',ref='2')
    revert=dict(loss,kind='reversal',id='r',parent='p',amount=31,ref='3')
    assert reconcile([revert,pay,loss,pay])['total']==531
    assert reconcile([loss,dict(pay,case=None)])['total'] is None


def test_payment_cannot_close_two_lots():
    from tasks.native_finance.verified218 import bind
    link=dict(address='digest:1:8',id='c1',kind='payment',proof='ACT')
    line=dict(address='digest:1:8',kind='payment',amount=500,ref='file:8',sku='001')
    lot=dict(market='ozon',store='7100',batch='A',sku='001',lossLinks218=[link])
    report=dict(evidence=[line])
    assert bind([lot,dict(lot,batch='B')],report)=={('001','A'):None,('001','B'):None}
    assert bind([lot],dict(evidence=[line,line]))[('001','A')] is None
    assert bind([lot],dict(evidence=[dict(line,sku='002')]))[('001','A')] is None
    assert bind([lot],dict(evidence=[dict(line,kind='reversal')]))[('001','A')] is None
    assert bind([lot],None)[('001','A')] is None

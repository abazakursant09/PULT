import json
import sqlite3
from hashlib import sha256
import pytest
from test_native_finance_sku_fixtures import book
from test_planning210 import scenario
from tasks.native_finance.receipt216 import accept,report
from tasks.native_finance.provenance import ReviewedExports, ReviewedExport
from tasks.native_finance.archive216 import save
from tasks.native_finance.owner_pulse import overview

# Test-only stand-ins. Not marketplace headers.
LAYOUT=dict(batch='test lot',sku='test sku',received='test counted',day='test day',doc='test document')
FORMS=dict(wildberries='wb-reconciliation',ozon='ozon-counted-act',yandex='ym-secondary-act')


def example(market,owner='demo',amount=4):
    store='910703' if market=='yandex' else '7100'
    channel=sha256(json.dumps((owner,market,market,store)).encode()).hexdigest()
    plan=dict(market=market,store=store,sku='321',batch='7215',qty=5,decision='fast',label='Ускорить',
              fee=200,donor_loss=0,forecast=3000,start='2026-10-01',deadline='2026-10-10',end='2026-10-31')
    if market=='wildberries':
        raw=book([['Баркод','Артикул WB','Размер','Бренд','Категория','Запланированно','В упаковке','Принято складом'],
                  ['4567',321,'S','Тест','Обувь',5,5,amount]])
    else:
        raw=book([list(LAYOUT.values()),['7215','321',amount,'2026-10-08','ACT-01']])
    digest=sha256(raw).hexdigest()
    reg=ReviewedExports([ReviewedExport(digest,market,store,('2026-10-01/2026-10-31',),'EXPORT-01','TEST-01')])
    meta=dict(market=market,store=store,channel=channel,batch='7215',doc='ACT-01',day='2026-10-08',
              sha256=digest,final=True,form=FORMS[market],export_ref='EXPORT-01')
    return channel,plan,raw,meta,reg


def seed216(path,owner):
    scenario(path,owner)
    with sqlite3.connect(path) as db:
        for market in FORMS:
            channel,plan,raw,meta,reg=example(market,owner)
            assert save(db,channel,plan)
            if market=='wildberries':
                result=accept(db,channel,plan,[(raw,meta)],reg)
                assert result['status']=='short',result


@pytest.mark.parametrize('market',FORMS)
@pytest.mark.parametrize('amount,status',[(0,'short'),(4,'short'),(5,'complete'),(6,'over')])
def test_checked(market,amount,status):
    channel,plan,raw,meta,reg=example(market,amount=amount)
    db=sqlite3.connect(':memory:')
    assert save(db,channel,plan)
    def verify(m,registry=reg):
        return accept(db,channel,plan,[(raw,m)]*2,registry,{FORMS[market]:LAYOUT})
    result=verify(meta)
    assert result['status']==status and result['received']==amount,result
    assert verify(meta,ReviewedExports())['status']=='conflict'
    assert verify(dict(meta,batch='wrong'))['received'] is None
    assert verify(dict(meta,channel='other'))['received'] is None
    assert verify(dict(meta,form='trust'))['received'] is None
    if market!='wildberries':
        assert accept(db,channel,plan,[(raw,meta)],reg)['received'] is None
    assert report(db,channel,market,plan['store'])[0]['received'] is None


def test_dashboard(tmp_path):
    path=tmp_path/'only216.sqlite'
    seed216(path,'demo')
    shops=[('wildberries','WB','wildberries','7100')]
    item,=overview(str(path),shops,'demo')
    assert item['receipts216'][0]['delta']==-1
    assert not overview(str(path),shops,'other')

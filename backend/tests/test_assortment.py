from datetime import date,timedelta
import pytest
from tasks.native_finance.assortment import project

period='2026-08-01/2026-08-31'


def sample(sku,unit,period,market):
    end=date.fromisoformat(period.split('/')[1])
    i=['wildberries','ozon','yandex'].index(market)
    series={'Кружка':[4,5,4,5,4,5,4,5,4,5],'Варежки':[1,4,0,1,4,0,1,4,0,1],
            'Набор тарелок':[20]*10}[sku]
    weeks=[dict(end=str(end-timedelta(days=7*(9-j))),units=x,availableDays=7,comparable=True)
           for j,x in enumerate(series)]
    row=dict(sku=sku,unit=unit,period=period,asOf=str(end),verified=True,complete=True,
             arrivesBeforeWindow=True,weeks=weeks,stock=10,reserved=2,incoming=0,
             limit=7,fixed=300,pack=1,minimum=1,netUnit=9000,supplierSku=sku,revenue=14002)
    if sku=='Набор тарелок':
        row.update(stock=[19,18,19][i],incoming=int(i==2),netUnit=[8100,9100,10100][i],
                   pack=[1,2,2][i],revenue=24002)
    if sku=='Варежки':
        row.update(netUnit=11000,revenue=27000,stock=15)
    if sku=='Кружка' and market=='ozon':
        row.update(substitution=dict(verified=True,matched=True,inStock=True,sameTerms=True,
                    peer='Варежки',ownBefore=6,ownAfter=10,peerBefore=8,peerAfter=5))
    return row


@pytest.mark.parametrize('bad',['verified','complete','reserved','period','unit','asOf','arrivesBeforeWindow','pack'])
def test_bad(bad):
    d=sample('Кружка','штука',period,'ozon')
    d[bad]=False
    assert project(d,'Кружка','штука',period) is None


def test_matched():
    d=sample('Кружка','штука',period,'ozon')
    assert project(d,'Кружка','штука',period)['overlap']==3
    d['substitution']['matched']=False
    assert 'overlap' not in project(d,'Кружка','штука',period)
    d['weeks'][2]['availableDays']=4
    assert project(d,'Кружка','штука',period) is None


def test_unrelated_pair():
    from test_owner_profit import fixture
    from tasks.native_finance.owner_profit import project as portfolio
    from tasks.native_finance.pilot_report import fingerprint
    binding=['ozon','7',['2026-07-01/2026-07-31',period]]
    data=fixture('ozon',binding[2])
    data['products']['Кружка']['assortment']=sample('Кружка','штука',period,'ozon')
    extra=dict(owner='demo',binding=fingerprint(binding),margin=data)
    assert 'peer' not in portfolio(binding,'demo',extra)[0]['assortment']

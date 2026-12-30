import pytest
from tasks.native_finance.stock_calendar import project


def sample(row):
    def offer(price,days,fee):
        return dict(verified=True,net=True,price=price,limit=20,days=days,fee=fee)
    def event(key,day,value):
        return dict(id=key,day=day,amount=value,confirmed=True)
    return dict(verified=True,completeCash=True,excludesPlan=True,asOf=row['asOf'],
                unit=row['unit'],sku=row['sku'],prepaid=True,production=1,shipping=1,intake=1,
                eta=1,aged=10 if row['sku']=='Чайная пара' else 0,daily=50,ageDays=60,
                sale=offer(11800,5,100),move=offer(11400,12,500),
                rolling=dict(verified=True,weeklyLimit=True,complete90=True,incrementalOnly=True,asOf=row['asOf'],
                    lag=7,loan=dict(verified=True,allIn=True,principal=25000,fee=1200,due=30),
                    moves=[dict(id='rent',until=15,approved=True,free=True)],
                    later=[event('rent2',33,-15000),event('rent3',63,-15000)]),
                payments=[event('rent',3,-15000),event('payout',5,20000),event('fees',12,-4500)],
                **{'return':offer(12500,7,300)})


def fixture():
    r=dict(sku='Чайная пара',unit='пара',stock=15,incoming=1,reserved=2,asOf='2026-08-31')
    return dict(r,calendar=sample(r))


@pytest.mark.parametrize('bad',['eta','aged','unit','asOf','verified','prepaid','production','sku'])
def test_scope(bad):
    r=fixture()
    r['calendar'][bad]=False
    assert project(r) is None


def test_partial():
    r=fixture()
    r['calendar']['return']['verified']=False
    r['calendar']['completeCash']=False
    out=project(r)
    assert 'payments' not in out and set(out['offers'])=={'sale','move'}


def test_missing_eta():
    r=fixture()
    del r['calendar']['eta']
    assert project(r) is None
    r['incoming']=0
    assert project(r)['eta'] is None


@pytest.mark.parametrize('bad',['weeklyLimit','verified','complete90','asOf','incrementalOnly','lag'])
def test_rolling_missing(bad):
    row=fixture()
    row['calendar']['rolling'][bad]=False
    terms=project(row)
    assert 'rolling' not in terms and terms['payments']


def test_only_approved():
    row=fixture()
    assert project(row)['rolling']['moves']==[dict(id='rent',until=15)]
    row['calendar']['rolling']['moves'][0]['approved']=False
    assert project(row)['rolling']['moves']==[]

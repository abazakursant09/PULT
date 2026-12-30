from datetime import date,timedelta
from copy import deepcopy
import pytest
from tasks.native_finance.scenario import trial,calibrate


def sample(period,market):
    end=date.fromisoformat(period.split('/')[1])
    weeks=[dict(end=str(end-timedelta(days=7*(9-i))),units=10+i,availableDays=7,comparable=True) for i in range(10)]
    proof=dict(verified=True,matched=True,equalExposure=True,noStockout=True,linked=True,mature=True)
    data=dict(verified=True,period=period,stockDate=str(end),sku='Набор тарелок',unit='комплект',weeks=weeks,
              available=19 if market=='wildberries' else 32,reserved=2,netOfFee=True,
              forward=1000,reverse=500,weeklySpend=10000,
              price=dict(**proof,base=12000,test=14000,control=90,treated=81,orders=100,unchangedAds=True),
              returns=[dict(id=str(i),closed=str(end-timedelta(days=7*i)),price=14000,
                            orders=100,returned=x,linked=True,complete=True) for i,x in enumerate([5,10,20])])
    if market!='yandex':
        data['ads']=dict(**proof,price=12000,control=16,exposed=19,attributed=8,
                         spend=18000,exposedCosts=19000,controlCosts=16000)
    return data


def run(d):
    return trial(d,'Набор тарелок','комплект','2026-08-01/2026-08-31')


@pytest.mark.parametrize('market,stock',[('wildberries',17),('ozon',30),('yandex',30)])
def test_good(market,stock):
    r=run(sample('2026-08-01/2026-08-31',market))
    assert (r['raw'],r['shift'],r['demand'],r['spread'])==(18,2,20,2)
    assert r['stock']==stock and r['rates']==[500,1000,2000]
    assert ('ads' in r)==(market!='yandex')


@pytest.mark.parametrize('bad',['stockDate','unit','sku','period','verified','netOfFee','available','reserved'])
def test_scope(bad):
    d=sample('2026-08-01/2026-08-31','ozon')
    d[bad]=False
    assert run(d) is None


def test_bad_proofs():
    d=sample('2026-08-01/2026-08-31','ozon')
    for section,key in [('price','mature'),('price','equalExposure'),('price','unchangedAds'),('ads','linked'),('ads','matched')]:
        copy=deepcopy(d)
        copy[section][key]=False
        r=run(copy)
        assert r is None if section=='price' else 'ads' not in r
    d['returns'][1]['linked']=False
    assert run(d) is None


def test_not_always_correct():
    d=sample('2026-08-01/2026-08-31','ozon')
    for i,w in enumerate(d['weeks']):
        w['units']=10+i%2
    assert run(d)['shift']==0
    d['weeks'][3]['availableDays']=6
    assert run(d) is None

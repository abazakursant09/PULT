import pytest
from test_quality76 import bundle,book
from test_docs77 import full77
from tasks.native_finance.quality76 import link
from tasks.native_finance.supply77 import TITLE,HEADER,join77,ReportError


def inputs77(kind,change=None):
    market,store,v,docs,act=bundle(kind)
    v['quality76']=link(v,market,store,docs,act)
    p=max(v['intake']['periods'])
    sku=v['quality76'][0]['sku']
    pair=list(full77(market,store,p,sku))
    plan=[[TITLE,market,store,p],HEADER,
          [sku,'А-12','Фабрика А',45,600000,50,13000,1500],
          [sku,'Б-17','Фабрика Б',40,600000,50,13000,1500]]
    if change:
        change(plan)
    return market,store,v,docs+[act],pair,book(plan)


@pytest.mark.parametrize('kind',['wb','ozon','ym'])
def test_full(kind):
    m,s,v,d,p,a=inputs77(kind)
    for pair in (p,p[::-1]):
        rows=join77(v,m,s,pair,a,len(d))
        assert sum(x['loss'] for x in rows)==dict(ozon=8000,wb=5500,ym=4300)[kind]
        if kind=='ozon':
            assert sorted((x['supplier'],x['loss']) for x in rows)==[('Фабрика А',6000),('Фабрика Б',2000)]


@pytest.mark.parametrize('change',[lambda p:p.pop(),lambda p:p[-1].__setitem__(2,'Другой'),
    lambda p:p[0].__setitem__(2,'999'),lambda p:p[-1].__setitem__(4,1),lambda p:p[-1].__setitem__(3,-1)])
def test_hold(change):
    m,s,v,d,p,a=inputs77('ozon',change)
    with pytest.raises(ReportError):
        join77(v,m,s,p,a,len(d))

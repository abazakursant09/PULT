import pytest
from test_supply77 import inputs77,book,join77
from tasks.native_finance.plan78 import read78,TITLE,COLUMNS,ReportError


def ready78(kind,edit=None):
    m,s,v,d,p,a=inputs77(kind)
    v['suppliers77']=join77(v,m,s,p,a,len(d))
    period=max(v['intake']['periods'])
    sku=v['suppliers77'][0]['sku']
    rows=[[TITLE,m,s,period,450000],COLUMNS,
          [sku,60,30,20,0,2,13000,1500,'Фабрика А','По приёмке',45,2,2,1,3],
          [sku,60,30,20,0,2,13000,1500,'Фабрика Б','По приёмке',40,2,2,1,0],
          ['Маяк',20,30,8,0,1,13000,1500,'Восток',8000,15,4,3,1,0],
          ['Маяк',20,30,8,0,1,13000,1500,'Север',8500,12,1,1,1,0],
          ['Маяк',20,30,8,0,1,13000,1500,'Запад',7000,12,8,5,1,2],
          ['Лён',3,30,10,1,9,11000,1000,'Восток',6500,20,1,1,1,0]]
    if edit:
        edit(rows)
    return m,s,v,d+list(p)+[a,book(rows)]


@pytest.mark.parametrize('kind',['ozon','wb','ym'])
def test_ready(kind):
    m,s,v,docs=ready78(kind)
    plan=read78(v,m,s,docs[-1],len(docs))
    assert len(plan['items'])==3 and plan['budget']==450000
    assert sorted(o['cost'] for o in plan['items'][0]['offers'])[0]==dict(ozon=10840,wb=10850,ym=10832)[kind]


@pytest.mark.parametrize('edit',[lambda r:r[0].__setitem__(2,'999'),lambda r:r[0].__setitem__(3,'old'),
    lambda r:r.append(r[-1]),lambda r:r.pop(2),lambda r:r[2].__setitem__(9,1),
    lambda r:r[4].__setitem__(3,3),lambda r:r[2].__setitem__(11,-1)])
def test_invalid(edit):
    m,s,v,docs=ready78('ozon',edit)
    with pytest.raises(ReportError):
        read78(v,m,s,docs[-1],len(docs))

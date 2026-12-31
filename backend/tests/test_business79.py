import pytest
from test_history203 import book
from test_wb75 import full75 as wb
from test_ym75 import full75 as ym
from test_ozon75 import full75 as oz
from tasks.native_finance.business79 import TITLE,FIELDS,parse79,ReportError

SCENES={'ozon':(oz,'42',8,8000,13000,'2026-12-10'),'wildberries':(wb,'321',10,10000,16000,'2026-12-03'),'yandex':(ym,'test-sku',15,7000,10500,'2026-12-11')}


def case79(m,edit=None):
    files,sku,stock,cost,net,pay=SCENES[m]
    s='910703' if m=='yandex' else '7100'
    data=[[TITLE,m,s,'2026-12-01',150000,130000,50000],
          ['Склад','Чехол',12],['Склад','Лён',0],
          ['Деньги','2026-12-04',-20000],['Деньги','2026-12-09',120000],FIELDS,
          ['Чехол',sku,stock,cost,net,25,pay,100,35,30,35*(net-cost),30*(net-cost),0,
           30,30,4,6,2,32,30,2,8,4,5000,6000,4500,5500]]
    if m=='yandex':
        data.append(['Лён','Лён-08',12,6500,9300,10,pay,100,4,0,11200,0,65,
                     0,30,0,0,0,0,30,0,0,0,3700,4900,5300,3000])
    if edit:
        edit(data)
    return files()+[book(data)]


@pytest.mark.parametrize('market',SCENES)
def test_market(market):
    docs=case79(market)
    v=parse79(docs[-1],market,'910703' if market=='yandex' else '7100',len(docs))
    assert v['budget']==150000 and v['pool']['Чехол']==12


@pytest.mark.parametrize('edit',[lambda r:r.append(r[-1]),lambda r:r[0].__setitem__(2,'999'),
    lambda r:r[-1].__setitem__(0,'другой'),lambda r:r[-1].__setitem__(15,31),
    lambda r:r[-1].__setitem__(6,'2026-10-10'),lambda r:r[1].__setitem__(2,-1)])
def test_bad(edit):
    with pytest.raises(ReportError):
        parse79(case79('ozon',edit)[-1],'ozon','7100',3)

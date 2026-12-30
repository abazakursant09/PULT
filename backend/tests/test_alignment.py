import pytest
from tasks.native_finance.account_profile import GroupUpdate,save_groups
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book

def test_groups(tmp_path):
    p=tmp_path/'g.sqlite'
    owner=('seller','1','ozon','42')
    patch=GroupUpdate(version=0,names={'42':'Общая'})
    assert save_groups(p,owner,patch)['version']==1
    with pytest.raises(ValueError):
        save_groups(p,owner,patch)
    assert save_groups(p,('other',*owner[1:]),GroupUpdate(version=0,names={}))['names']=={}
    assert save_groups(p,owner,GroupUpdate(version=1,names={'43':'Общая'}))['names']=={'42':'Общая','43':'Общая'}
    assert save_groups(p,owner,GroupUpdate(version=2,names={'42':''}))['names']=={'43':'Общая'}

@pytest.mark.parametrize('label',['Номер отчёта','ID начисления','Номер заказа'])
def test_large_container(label):
    data=book([[label,'SKU','Сумма']]+[[n+1,n%1000+1,101] for n in range(25000)])
    sheet,=read_xlsx(data)
    assert len(sheet.rows)==25001
    assert sum(list(r.values())[-1] for _,r in sheet.rows[1:])==2525000


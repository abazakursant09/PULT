import pytest
from tasks.native_finance.account_profile import Update, profile

def test_independent_scopes_and_version(tmp_path):
    path=tmp_path/'history.sqlite'
    scope=('owner','shop','ozon','1')
    data=Update(version=0,terms={'sku':['95','3','4','7','30']},expenses={},prices=[])
    assert profile(path,scope,data).version==1
    for i in range(4):
        other=list(scope)
        other[i]='other'
        assert profile(path,other).terms=={}
    with pytest.raises(ValueError):
        profile(path,scope,data)
    assert profile(path,scope).terms==data.terms

@pytest.mark.parametrize('bad',['-10','10.123','NaN','',None])
def test_invalid_price(bad):
    with pytest.raises(ValueError):
        Update(version=0,terms={'sku':[bad,'3','4','7','30']},expenses={},prices=[])

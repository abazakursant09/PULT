import pytest
from test_owner_pulse import reports, history, overview, build_configured_intake_preview
from tasks.native_finance import source350

@pytest.mark.parametrize("market",["wildberries","ozon","yandex"])
def test_bridge(tmp_path,market):
    files,p=reports(market)
    store="910703" if market=="yandex" else "7100"
    key=("seller","key",market,store)
    view=build_configured_intake_preview(market,store,files,p,reviewed_path=None)
    path=tmp_path/"history.sqlite"
    expected=source350.project(market,view)
    assert all(r['title']!='Не удалось сверить строки XLSX' for r in expected),expected
    for _ in range(2):
        history(path,key,view,files)
        shops=[("key","Demo",market,store)]
        result=overview(path,shops,"seller")[0]
        assert result["source350"]==expected and result['count']==1
        assert not overview(path,shops,"other")

@pytest.mark.parametrize('bad',[0.1,True,2**53,-2**53])
def test_invalid(monkeypatch,bad):
    row=dict(sku='123',title='T',detail='D',action='A',amount=bad,status='fact')
    monkeypatch.setattr(source350.wb321,'extract',lambda v:[row])
    result=source350.project('wildberries',{})
    assert result[0]['status']=='hold' and result[0]['amount'] is None


import pytest
from test_history203 import financial
from test_wb74 import full74 as wb
from test_ym74 import full74 as ym
from test_ozon74 import full74 as oz
from tasks.native_finance.returns74 import preview74
from tasks.native_finance.summary_history import history
from tasks.native_finance.xlsx import ReportError


@pytest.mark.parametrize('market,store,books',[
    ('wildberries','7100',wb),('yandex','910703',ym),('ozon','7100',oz)])
def test_cohort_history(tmp_path,market,store,books):
    from test_signals201 import month
    base=[month('07','31',-18),month('08','31',-22)] if market=='ozon' else financial(market)
    extra=books()
    path=str(tmp_path/'history.sqlite')
    scope=('demo','local',market,store)
    for files in [base+extra,[extra[0]]+base+extra]:
        view=preview74(market,store,files,'auto',reviewed_path=None)
        assert len(view['documentReview']['documents'])==len(files)
        assert len(history(path,scope,view,files))==1
    with pytest.raises(ReportError):
        preview74(market,store,base+(ym() if market=='ozon' else oz()),'auto',reviewed_path=None)

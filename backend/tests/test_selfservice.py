import pytest
from test_owner_pulse import reports
from tasks.native_finance.native_intake import build_configured_intake_preview, IntakePeriodError, IntakeReviewError
from tasks.native_finance.report_preview import BindingError
from tasks.native_finance.xlsx import ReportError


def read(m,books,p='auto',shop=None):
    return build_configured_intake_preview(m,shop or ('910703' if m=='yandex' else '7100'),books,p,reviewed_path=None)


@pytest.mark.parametrize('market',['wildberries','ozon','yandex'])
def test_auto(market):
    files,p=reports(market)
    assert read(market,files)==read(market,files,p)
    assert read(market,files[::-1]+[files[0]])['intake']['periods']==p.split(',')
    with pytest.raises(BindingError):
        read(market,files,shop='7111')
    with pytest.raises(ReportError):
        read(market,files+[b'PKbad'])
    with pytest.raises(IntakeReviewError) as exc:
        read(market,files,p.split(',')[0])
    assert isinstance(exc.value.cause, IntakePeriodError)
    assert exc.value.reason=='intake_period_mismatch'
    with pytest.raises(IntakePeriodError):
        read(market,files,None)


def test_too_many_periods():
    from test_delivery_watch import rounds
    data=rounds('wildberries')
    with pytest.raises(IntakePeriodError):
        read('wildberries',data[0][0]+data[1][0][2:])


import pytest
from tasks.native_finance.native_intake import build_intake_preview, ReportError
from test_native_finance_sku_charges import ozon_accruals

PERIODS = '2026-09-01/2026-09-30,2026-10-01/2026-10-31'


def sample(month, cost, **kwargs):
    return ozon_accruals(month, '30' if month == '09' else '31', [
        ('1', 'Услуги доставки', 'Логистика', cost, 86205, 'SYNTH-9061', None),
    ], **kwargs)


def run(*files):
    return build_intake_preview('ozon', '7100', files, PERIODS)


def test_same_store_comparison():
    a, b = sample('09', -80), sample('10', -100)
    pair = run(a, b)['comparison']
    assert pair == run(b, a, b)['comparison']
    assert pair['days'] == 30
    assert pair['totals'][0][1:4] == ['80,00 ₽', '100,00 ₽', '+20,00 ₽']
    assert run(a, sample('10', -95))['comparison']['totals'][0][3] == '+15,00 ₽'


def test_wrong_store():
    with pytest.raises(ReportError):
        run(sample('09', -80), sample('10', -100, shop='7101'))


def test_wrong_total():
    from test_native_finance_reviewed_registry import _replace
    b = sample('10', -100, wrong_total=True)
    b = _replace(b, ('-99', '-99.99'))
    from tasks.native_finance.xlsx import read_xlsx
    from decimal import Decimal
    assert Decimal('-99.99') in read_xlsx(b)[0].rows[-1][1].values()
    try:
        result = run(sample('09', -80), b)
    except ReportError:
        return
    assert 'comparison' not in result

import pytest

from tasks.native_finance.control224 import control


PREVIOUS = dict(inspected=3, defects=2, loss=100)
CURRENT = dict(inspected=5, defects=1, loss=120)


def test_scale_by_inspected_not_defects():
    result = control(PREVIOUS, CURRENT, 12)
    assert result["net"] == 34  # floor(100 * 5 / 3) - 120 - 12
    assert "не доказывает причинную связь" in result["note"]


def test_negative_result_is_not_clamped_or_truncated():
    assert control(PREVIOUS, dict(CURRENT, loss=167), 0)["net"] == -1


def test_confirmed_zero_loss_and_large_integer_precision():
    zero = dict(CURRENT, defects=0, loss=0)
    assert control(zero, zero, 7)["net"] == -7
    large = dict(PREVIOUS, loss=10**18 + 1)
    assert control(large, zero, 0)["net"] == 1666666666666666668


@pytest.mark.parametrize("bad", [
    None, {}, dict(PREVIOUS, inspected=0), dict(PREVIOUS, inspected=None),
    dict(PREVIOUS, defects=None), dict(PREVIOUS, defects=4), dict(PREVIOUS, defects=-1),
    dict(PREVIOUS, loss=None), dict(PREVIOUS, loss=-1), dict(PREVIOUS, loss=False),
    dict(PREVIOUS, inspected=3.0),
])
def test_unusable_batch_on_either_side(bad):
    assert control(bad, CURRENT, 0)["net"] is None
    assert control(PREVIOUS, bad, 0)["net"] is None


@pytest.mark.parametrize("expense", [None, -1, True, 0.5])
def test_invalid_expense(expense):
    assert control(PREVIOUS, CURRENT, expense)["net"] is None

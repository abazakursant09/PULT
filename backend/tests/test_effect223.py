import pytest

from tasks.native_finance.effect223 import effect


BEFORE = dict(sold=3, returned=2, cost=100, profit=-30)
AFTER = dict(sold=5, returned=1, cost=120, profit=50)


def test_normalize_by_sales_and_charge_expense_once_per_metric():
    result = effect(BEFORE, AFTER, 12)
    assert result["net"] == 34  # floor(100 * 5 / 3) - 120 - 12
    assert result["delta"] == 68
    assert "не доказывает причинную связь" in result["note"]


def test_negative_fraction_floors_and_unknown_profit_stays_unknown():
    result = effect(BEFORE, dict(AFTER, cost=167, profit=None), 0)
    assert result["net"] == -1
    assert result["delta"] is None


@pytest.mark.parametrize("change", [dict(sold=None), dict(sold=0, returned=0), dict(cost=None)])
def test_profit_comparison_is_independent_of_freight(change):
    result = effect(dict(BEFORE, **change), AFTER, 90)
    assert result["net"] is None
    assert result["delta"] == -10


def test_unknown_expense_and_confirmed_zero_are_distinct():
    result = effect(BEFORE, AFTER, None)
    assert result["net"] is result["delta"] is None
    period = dict(AFTER, returned=None, cost=0, profit=0)
    result = effect(period, period, 0)
    assert result["net"] == result["delta"] == 0


@pytest.mark.parametrize("change", [
    dict(sold=-1), dict(returned=-1), dict(cost=-1), dict(profit=1.5), dict(cost=True),
])
def test_invalid_period(change):
    with pytest.raises(ValueError):
        effect(BEFORE, dict(AFTER, **change), 0)


@pytest.mark.parametrize("expense", [-1, False, 0.5])
def test_invalid_expense(expense):
    with pytest.raises(ValueError):
        effect(BEFORE, AFTER, expense)

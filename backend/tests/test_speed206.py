import pytest

from tasks.native_finance.speed206 import speed


def _samples():
    a = dict(price=12345, units=3, days=2, available=True, promo="regular",
             start="2024-02-28", sku="42", market="ozon", store="7100")
    return [a, dict(a, start="2024-03-01", days=8, units=1)]


def test_weighted_rate_ceiling_and_adjacent_periods():
    rows = _samples()
    assert speed(3, rows[::-1]) == 8
    assert speed(4, rows) == 10
    rows[1].update(start="2024-04-01", units=0)
    assert speed(3, rows) == 10
    rows[0]["units"] = 0
    assert speed(3, rows) is None


@pytest.mark.parametrize("change", [
    {"price": 12346}, {"price": None}, {"promo": "sale"}, {"promo": ""},
    {"sku": "43"}, {"store": "7101"}, {"market": "yandex"},
    {"available": False}, {"available": 1}, {"start": "2024-02-29"},
    {"start": "2024-02-30"}, {"days": 0}, {"units": -1}, {"units": True},
])
def test_unusable_or_different_conditions(change):
    rows = _samples()
    rows[1].update(change)
    assert speed(3, rows) is None


def test_no_duplicates_or_partial_selection():
    a, b = _samples()
    assert speed(1, [a]) is None
    assert speed(1, [a, b, a]) is None
    assert speed(1, [a, b, dict(b, start="2024-03-15", price=12344)]) is None
    assert speed(0, [a, b]) is None
    assert speed(True, [a, b]) is None

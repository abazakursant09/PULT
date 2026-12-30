import pytest

from tasks.native_finance.gap211 import gap


@pytest.mark.parametrize("stock,sold,days,eta,units,first,span", [
    (0, 100, 1, "2024-02-29", 0, None, 0),  # delivery next morning
    (0, 0, 7, "2024-03-10", 0, None, 0),
    (2, 1, 1, "2024-03-02", 0, None, 0),  # last unit used before arrival
    (1, 1, 1, "2024-03-02", 1, "2024-03-01", 1),
    (0, 3, 1, "2024-03-02", 6, "2024-02-29", 2),
    (0, 2, 3, "2024-03-01", 0, None, 0),  # fractional demand only
    (1, 2, 3, "2024-03-05", 2, "2024-03-02", 3),
    (1, 3, 4, "2024-03-03", 1, "2024-03-02", 1),
    (10**18, 10**18 + 1, 1, "2024-03-01", 1, "2024-02-29", 1),
])
def test_gap_boundaries(stock, sold, days, eta, units, first, span):
    assert gap("2024-02-28", stock, sold, days, eta) == dict(units=units, first=first, span=span)


@pytest.mark.parametrize("bad", [
    {"end": None}, {"end": "2023-02-29"}, {"eta": "20240103"},
    {"eta": "2024-01-02T08:00:00"}, {"eta": "2024-01-01"}, {"eta": "2023-12-31"},
    {"days": 0}, {"days": -1}, {"days": 1.5}, {"stock": -1}, {"stock": None},
    {"sold": -1}, {"sold": True}, {"sold": "1"},
])
def test_invalid_input(bad):
    args = dict(end="2024-01-01", stock=0, sold=1, days=1, eta="2024-01-03")
    assert gap(**(args | bad)) is None

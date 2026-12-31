import pytest

from tasks.native_finance.risk202 import assess


def sample(**changes):
    return dict(dict(sku="A", warehouse="Север", date="2026-03-01", available=4,
                     reserved=3, incoming=99, sold=12, days=6, ref="Лист 1, строка 2"), **changes)


def test_one_store_rate_and_no_repeated_stock():
    a = sample()
    b = sample(warehouse="Юг", available=6, ref="Лист 1, строка 3")
    result = assess([a, b])
    assert result == assess([b, a, a]) == assess([a, dict(b, sold=None, days=None)])
    line, = result
    assert "10 ед." in line and "12 ед. за 6" in line and "5 полных" in line


@pytest.mark.parametrize("changes", [
    {"days": None}, {"sold": None}, {"days": 0}, {"sold": 0},
    {"sold": -1}, {"days": True}, {"sold": 2.5},
])
def test_no_horizon_without_valid_rate(changes):
    line, = assess([sample(**changes)])
    assert "4 ед." in line and "покроет" not in line and "₽" not in line


@pytest.mark.parametrize("changes", [
    {"warehouse": "Юг", "date": "2026-03-02"},
    {"warehouse": "Юг", "sold": 13},
    {"warehouse": "Юг", "days": 7},
    {"available": 8}, {"available": False}, {"date": "2026-02-30"},
])
def test_inconsistent_rows_do_not_produce_estimate(changes):
    line, = assess([sample(), sample(**changes)])
    assert "покроет" not in line


def test_stockout_is_not_an_estimate_of_lost_revenue():
    assert assess([]) == []
    a, b = assess([sample(sku="B", available=0), sample(available=1)])
    assert "менее суток" in a
    assert "Запас исчерпан" in b and "₽" not in b
    line, = assess([sample(), sample(warehouse="Юг", available=0)])
    assert "Нулевой остаток: Юг" in line and "2 полных" in line
    assert "Запас исчерпан" not in line

import pytest

from tasks.native_finance.capital204 import assess


def _item(sku="42", **changes):
    return dict({"market": "ozon", "sku": sku, "balance": 5, "stock": 2,
                 "cost": 1234, "incoming": 100, "sold": 30, "days": 31,
                 "weekly": None, "revenue": 50000, "lead": 2, "horizon": 14}, **changes)


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_balance_once_in_kopecks(market):
    rows = [_item(market=market), _item("43", market=market, cost=3001, balance=3)]
    result = assess(rows)
    assert result == assess(rows[::-1])
    assert "151,73" in result[0] and "не убыток" in result[0]
    assert "SKU 43" in result[1] and "90,03" in result[2]
    assert "61,70" in result[3] and "24,68" in result[3]
    assert result == assess([dict(r, incoming=None, revenue=None, sold=None) for r in rows])


@pytest.mark.parametrize("bad", [{"cost": None}, {"cost": -1}, {"cost": False}, {"stock": 6},
                                 {"balance": None}, {"balance": -1}, {"stock": -1}])
def test_unpriced_or_inconsistent_is_not_zero(bad):
    lines = assess([_item(), _item("43", **bad)])
    assert "Частичная" in lines[0] and "61,70" in lines[0]
    assert "SKU 43" in lines[-1] and "₽" not in lines[-1]


def test_empty_balance_and_unknown_availability():
    assert "0,00" in assess([_item(stock=0, balance=0, cost=None)])[0]
    assert "61,70" in assess([_item(stock=None)])[0]
    assert "0,00" in assess([_item(cost=0)])[0]


def test_no_mixed_or_duplicate_totals():
    for batch in ([], [_item(), _item()], [_item(), _item("43", market="yandex")]):
        assert "₽" not in "".join(assess(batch))

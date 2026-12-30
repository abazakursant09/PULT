import pytest

from tasks.native_finance.actions204 import assess


def item(sku="101", **changes):
    return dict(dict(sku=sku, market="ozon", revenue=90000, stock=5, balance=15,
                     incoming=7, sold=8, days=28, weekly=[2, 2, 2, 2], lead=4,
                     horizon=7, cost=1001, extra=3, value=3003, abc="A", xyz="X"),
                **changes)


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_rank_by_excess_value_once_not_revenue_or_stock(market):
    first = item("201", market=market, cost=1501, value=4503, revenue=1, abc="C")
    second = item(market=market)
    lines = assess([second, first, dict(first)])
    assert lines == assess([first, second])
    assert len(lines) == 2 and lines[0].startswith("Сначала: SKU 201")
    assert "45,03 ₽" in lines[0] and "30,03 ₽" in lines[1]
    assert all(line.count("₽") == 1 and "прибыл" not in line and "эконом" not in line for line in lines)


def test_ties_and_unknown_class():
    rows = [item("1", abc=None, xyz=None), item("2"), item("3", xyz="Z", abc="C"), item("4", xyz="Z")]
    lines = assess(rows)
    assert lines == assess(rows[::-1])
    assert [s.split("SKU ")[1].split()[0] for s in lines] == ["4", "3", "2", "1"]
    assert "всплески" in lines[0] and "переноса" in lines[1]
    assert "полным неделям" in lines[-1]


@pytest.mark.parametrize("change", [dict(cost=None), dict(value=3002), dict(value=None),
                                    dict(extra=True), dict(stock=None), dict(stock=2)])
def test_no_unsupported_money(change):
    lines = assess([item(**change), item("102")])
    assert "30,03 ₽" in lines[0] and "SKU 102" in lines[0]
    assert "₽" not in lines[1]


def test_conflict_not_double_counted_and_no_cross_market():
    rows = [item(), item(cost=1002, value=3006)]
    assert assess(rows) == assess(rows[::-1])
    assert len(assess(rows)) == 1 and "₽" not in assess(rows)[0]
    assert "₽" not in assess([item(), item("102", market="yandex")])[0]
    assert assess([item(extra=0, value=0)]) == assess([]) == []

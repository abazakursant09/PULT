import pytest

from tasks.native_finance.budget204 import assess


def item(sku="A", **changes):
    return dict(sku=sku, market="ozon", revenue=90000, stock=3, balance=100,
                incoming=1, sold=10, days=10, cost=101, lead=2, horizon=7,
                weekly=None, abc=None, xyz=None, extra=None, value=None) | changes


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_horizon_uses_free_stock_and_transit_once(market):
    lines = assess([item(market=market)], 303)
    assert "3 из 3 шт. · 3,03 ₽" in lines[2]
    assert "остаток 0,00 ₽" in lines[0]
    assert "покрывает" in assess([item(market=market, incoming=4)], 303)[0]


def test_common_budget_by_deadline_not_revenue_or_file_order():
    urgent = item("B", lead=4, revenue=1)
    other = item("A", cost=100)
    lines = assess([other, urgent], 502)
    assert lines == assess([urgent, other], 502)
    assert "SKU B" in lines[2] and "3 из 3" in lines[2]
    assert "1 из 3" in lines[3] and "Вне бюджета: 2" in lines[3]
    assert "4,03 ₽ из 5,02 ₽, остаток 0,99 ₽" in lines[0]


def test_only_demand_remaining_after_arrival_and_round_up_once():
    lines = assess([item(sold=5, days=3, stock=0, incoming=0, lead=5)], 10000)
    assert "4 из 4" in lines[2] and "Риск дефицита" in lines[2]
    assert "не успеет" in assess([item(lead=7)], 999)[0]


@pytest.mark.parametrize("key", ["stock", "incoming", "sold", "days", "cost", "lead", "horizon"])
def test_missing_value_blocks_only_this_sku(key):
    lines = assess([item("B", **{key: None}), item()], 303)
    assert "3 из 3" in lines[2] and "SKU B: уточните" in lines[3]


def test_no_budget_zero_budget_and_unusable_inputs():
    assert "только потребность" in assess([item()])[0]
    assert "0 из 3" in assess([item()], 0)[2]
    for budget in (-1, True, 2.5):
        assert "Проверьте" in assess([item()], budget)[0]
    for key in ("cost", "days", "horizon"):
        assert "уточните" in assess([item(**{key: 0})], 500)[0]
    assert "продаж нет" in assess([item(sold=0)], 500)[0]
    assert "повторы" in assess([item(), item()], 500)[0]
    assert "площадку" in assess([item(), item("B", market="yandex")], 500)[0]
    assert assess([]) == []

from tasks.native_finance.reinvest205 import assess


def item(sku="A", **changes):
    return dict(dict(sku=sku, market="ozon", buy=600, gain=700, limit=1,
                     profit=900000, weekly_profit=[900000], group=None, extra=None), **changes)


def sale(**changes):
    return item(extra=3, cost=20, offer=101, price=104, fee_bps=5000,
                variable=5, storage=11, **changes)


def test_combination_beats_best_ratio_and_respects_demand():
    a, b = item(), item("B", buy=500, gain=550, limit=2)
    result = assess([a, b, dict(b)], 1000)
    assert result == assess([b, a], 1000)
    assert result[0] == "Закупка: SKU B × 2 шт."
    assert "+11,00 ₽" in result[1]
    capped = assess([b, b], 3000)
    assert "× 2 шт." in capped[0] and "остаток 20,00 ₽" in capped[1]


def test_cheaper_tie_and_positive_forecast_only():
    rows = [item(), item("B", buy=550), item("C", buy=10, gain=0),
            item("D", gain=-1), item("E", gain=None), item("F", limit=None),
            item("G", limit=0), item("H", buy=True), item("I", buy=None)]
    lines = assess(rows, 600)
    assert lines[0] == "Закупка: SKU B × 1 шт."
    assert "остаток 0,50 ₽" in lines[1]


def test_sales_and_past_profit_never_fund_purchase():
    for budget in (None, 0, -1, True, 599):
        lines = assess([sale()], budget)
        assert not any("Закупка:" in line for line in lines)
        assert "Сценарий" in lines[-1]
    assert assess([item()]) == assess([item()], None)


def test_half_up_per_unit_and_storage_once():
    for market in ("ozon", "wildberries", "yandex"):
        lines = assess([sale(market=market)], 600)
        assert len(lines) == 3
        assert "сейчас 0,75 ₽, позже с хранением 0,70 ₽" in lines[-1]
        assert "позже: 0,05 ₽" in lines[-1]
        assert "Вложить 6,00 ₽ · остаток 0,00 ₽" in lines[1]


def test_missing_or_invalid_sale_inputs_no_scenario():
    for field, value in (("cost", None), ("extra", 0), ("fee_bps", 10000),
                         ("storage", None), ("variable", -1), ("offer", True)):
        assert len(assess([dict(sale(), **{field: value})], 600)) == 2


def test_conflicting_duplicates_and_mixed_markets_block_plan():
    for other in (item(limit=2), item(limit=True), item("B", market="yandex")):
        result = assess([item(), other], 10000)
        assert len(result) == 1 and "Закупка:" not in result[0]

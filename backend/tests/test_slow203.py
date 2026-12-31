import pytest

from tasks.native_finance.slow203 import assess


def snapshot(day, qty, warehouse="Север", **changes):
    return dict(sku="001", market="ozon", date=f"2026-04-{day:02d}", warehouse=warehouse,
                available=qty, reserved=13, incoming=20, ref=f"Лист 1, строка {day}",
                sold=0, days=30, start="2026-04-01", end="2026-04-30") | changes


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_stable_stock_on_multiple_dates_with_zero_sales(market):
    rows = [snapshot(day, 8, market=market) for day in (1, 15, 30)]
    result = assess(rows)
    assert len(result) == 2 and all("SKU 001" in line for line in result)
    assert "без изменения" in result[0] and "риск залеживания" in result[1]
    assert ("остаток по отчёту WB" in result[0]) == (market == "wildberries")
    assert all("₽" not in line and "неликвид" not in line for line in result)


def test_sort_and_deduplicate_without_counting_incoming_or_reserve():
    rows = [snapshot(1, 5), snapshot(1, 2, "Юг"), snapshot(30, 8), snapshot(30, 3, "Юг")]
    result = assess(rows)
    assert result == assess(rows[::-1] + [snapshot(1, 5, "  север ")])
    assert "7 шт. → 2026-04-30 — 11 шт. (+4 шт.)" in result[0]


def test_sales_unknown_not_zero_and_no_warehouse_rates():
    rows = [snapshot(1, 15, sold=None), snapshot(30, 10, sold=None)]
    first, second = assess(rows)
    assert "-5 шт." in first and "Нет данных о продажах" in second
    assert "продаж нет" not in second
    rows = [snapshot(day, 8, name, sold=6) for day in (1, 30) for name in ("А", "Б")]
    note = assess(rows)[1]
    assert "были продажи" in note and "риск залеживания" not in note


@pytest.mark.parametrize("change", [
    {"days": 29}, {"sold": None}, {"sold": 1}, {"sold": False},
    {"end": "2026-04-20"}, {"start": None}, {"start": "2026-04-31"},
])
def test_bad_sales_context_keeps_stock_change_not_warning(change):
    rows = [snapshot(1, 5), snapshot(30, 7)]
    if "sold" in change:
        rows[1].update(change)
    else:
        for row in rows:
            row.update(change)
    first, second = assess(rows)
    assert "+2 шт." in first and "риск залеживания" not in second


def test_replenishment_after_zero_not_continuous_stock():
    first, second = assess([snapshot(30, 7), snapshot(1, 7), snapshot(9, 0)])
    assert "минимум по снимкам — 0 шт." in first
    assert "риск залеживания" not in second


def test_single_date_duplicate_and_incomparable_history():
    assert assess([]) == []
    a, b = snapshot(1, 4), snapshot(30, 5)
    assert "один снимок" in assess([a, a])[0]
    for other in [snapshot(30, 7), snapshot(1, 2, "Юг"), snapshot(30, 5, sku="1"),
                  snapshot(30, 5, market="yandex"), snapshot(15, -1)]:
        result = assess([a, b, other])
        assert len(result) == 1 and "→" not in result[0]

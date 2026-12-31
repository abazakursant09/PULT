import pytest

from tasks.native_finance.purchase202 import assess


def stock(warehouse="А", **changes):
    return dict(sku="001", warehouse=warehouse, date="2026-04-30", available=6,
                reserved=3, incoming=10, ref=f"Остатки {warehouse}, строка 5",
                sold=8, days=4) | changes


def test_sales_counted_once_and_only_available_stock_covers_demand():
    a, b = stock(), stock("Б", available=2, reserved=None, incoming=None)
    result = assess([a, b])
    assert result == assess([b, a, a])
    text = " ".join(result)
    assert text.count("Продажи SKU по магазину: 8 шт.") == 1
    assert "складах: 8 шт." in text and "4 полных дн." in text
    assert "резерв 3, в пути 10" in text
    assert "резерв нет данных, в пути нет данных" in text
    assert a["ref"] in text and b["ref"] in text
    assert "распределение не рассчитываем" in text and "свяжите партию" in text


def test_missing_sales_on_second_warehouse_do_not_cancel_store_observation():
    text = " ".join(assess([stock(), stock("Б", available=1, sold=None, days=None)]))
    assert "3 полных дн." in text


@pytest.mark.parametrize("other", [dict(sold=7), dict(days=6)])
def test_different_store_totals_block_cover_only(other):
    text = " ".join(assess([stock(), stock("Б", **other)]))
    assert "Расходятся" in text and "полных дн." not in text
    assert "складах: 12 шт." in text


def test_never_construct_a_rate_from_two_partial_records():
    assert "полных дн." not in " ".join(assess([stock(days=None), stock("Б", sold=None)]))


def test_latest_snapshot_not_an_accumulation():
    old = stock(date="2026-04-29", available=90, sold=99)
    assert assess([old, stock()]) == assess([stock()])
    text = " ".join(assess([old, stock("Б")]))
    assert "разные даты" in text and "полных дн." not in text


def test_conflicting_duplicates_are_isolated_by_sku():
    lines = assess([stock(), stock(available=5), stock(sku="1")])
    assert "SKU 001: сверьте" in lines[0]
    assert "SKU 1 " in lines[1] and "3 полных дн." in lines[1]


def test_incoming_is_not_available_and_zero_sales_is_not_a_forecast():
    text = " ".join(assess([stock(available=0, sold=0)]))
    assert "складах: 0 шт." in text and "срок покрытия не определён" in text
    assert "дату ближайшего поступления" in text
    assert assess([]) == []


@pytest.mark.parametrize("changes", [dict(days=0), dict(sold=-1), dict(available=True),
                                     dict(incoming=-1), dict(date="2026-02-30"), dict(ref="")])
def test_bad_input_never_produces_cover(changes):
    assert "полных дн." not in " ".join(assess([stock(**changes)]))

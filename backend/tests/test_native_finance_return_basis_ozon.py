import json
from decimal import Decimal as D

import pytest

from tasks.native_finance import ozon
from tasks.native_finance.return_basis_ozon import build
from tasks.native_finance.xlsx import Sheet


STORE = "7001"
SKU = "SYNTH-SKU"
POSTING = "SYNTH-POSTING-SECRET"


def _line(*, sale=0, refund=0, sold=0, returned=0, posting=POSTING, sku=SKU):
    return {1: D(1), 2: "Synthetic", 3: "Synthetic article", 4: sku,
            6: D(sale), 7: D(sold), 8: D(refund), 9: D(returned), 10: posting,
            11: "2026-10-25", 12: "SYNTH-INVOICE-SECRET", 13: "2026-10-26"}


def _sheet(lines, *, month=11, orders=True, store=None, document=None,
           start=1, control_delta=0):
    end = 31 if month == 10 else 30
    bounds = f"{start:02}.{month}.2026 по {end}.{month}.2026"
    preamble = ({1: f"Отчёт о реализации товара № {document or month} от {end}.{month}.2026"},
                {1: f"Реализация товаров за период с {bounds}"},
                {1: "ID магазина", 2: store} if store else {1: "Синтетический отчёт"})
    top = {4: ozon._SKU, 3: "Артикул", 2: "Название товара",
           6: "Реализовано", 8: "Возвращено клиентом"}
    bottom = {6: ozon._SALES, 7: "Кол-во", 8: ozon._RETURNS, 9: "Кол-во"}
    if orders:
        top.update({10: "Отправление", 12: "Продажа юридическому лицу"})
        bottom.update({10: "Номер", 11: "Дата", 12: "Номер счет-фактуры", 13: "Дата"})
    else:
        lines = [{c: value for c, value in row.items() if c < 10} for row in lines]
    sale = sum(row[6] for row in lines)
    refund = sum(row[8] for row in lines)
    return Sheet(tuple(enumerate((*preamble, top, bottom, *lines, {6: sale, 8: refund},
                                  {1: ozon._TOTAL, 2: sale - refund + control_delta}), 1)))


def _assert_source_only(result, expected):
    rows = result["rows"]
    assert [(row["period"], row["refs"]) for row in rows] == [
        (period, [f"Позаказный отчёт о реализации Ozon, {period}, строка {line}"])
        for period, line in expected
    ]
    assert len({row["key"] for row in rows}) == len(rows)
    for row in rows:
        assert set(row) == {"key", "sku", "period", "refs", "gap"}
        assert row["key"].startswith("ozon-") and len(row["key"]) == 69
        assert "фактической датой продажи" in row["gap"]
    assert POSTING not in json.dumps(result)
    assert "SYNTH-INVOICE-SECRET" not in json.dumps(result)
    return rows


def test_cross_month_partial_return_does_not_turn_shipment_or_invoice_into_sale_date():
    october = _sheet([_line(sale=90, sold=3)], month=10)
    november = _sheet([_line(refund=30, returned=1)])
    books = {b"nov": (november,), b"oct": (october,)}
    out = build(books, STORE)
    _assert_source_only(out, [("2026-11", 6)])
    assert build(dict(reversed(list(books.items()))), STORE) == out


def test_cumulative_over_return_keeps_two_distinct_source_references_not_stock():
    october = _sheet([_line(sale=60, sold=2)], month=10)
    november = _sheet([_line(refund=30, returned=1), _line(refund=60, returned=2)])
    _assert_source_only(build({b"oct": (october,), b"nov": (november,)}, STORE),
                        [("2026-11", 6), ("2026-11", 7)])


def test_negative_storno_in_realization_fails_closed():
    sheet = _sheet([_line(sale=60, sold=2), _line(refund=30, returned=1),
                    _line(refund=-30, returned=-1)])
    result = build({b"storno": (sheet,)}, STORE)
    assert result["rows"] == []
    assert "сверить" in result["note"]


def test_foreign_sale_and_foreign_return_with_same_reference_do_not_contribute():
    own = _sheet([_line(refund=30, returned=1)], store=STORE)
    foreign = _sheet([_line(sale=30, sold=1), _line(refund=30, returned=1)], store="7002")
    expected = build({b"own": (own,)}, STORE)
    _assert_source_only(expected, [("2026-11", 6)])
    assert build({b"foreign": (foreign,), b"own": (own,)}, STORE) == expected


def test_equal_amount_multiple_candidates_and_accrual_storno_do_not_join():
    sales = [_line(sale=30, sold=1), _line(sale=30, sold=1)]
    orders = _sheet([*sales, _line(refund=30, returned=1)])
    accrual = Sheet(((1, {1: ozon._ID, 2: ozon._BOOKED, 3: ozon._GROUP,
                          4: ozon._KIND, 5: "Сумма итого, руб."}),
                     (2, {1: POSTING, 2: "2026-11-04", 3: "Услуги доставки",
                          4: "Сторно", 5: D(30)})))
    base = build({b"orders": (orders,)}, STORE)
    _assert_source_only(base, [("2026-11", 8)])
    assert build({b"orders": (orders,), b"accrual": (accrual,)}, STORE) == base


def test_equal_net_does_not_hide_separate_sales_and_returns_mismatch():
    orders = _sheet([_line(sale=788, refund=788, sold=2, returned=2)])
    summary = _sheet([_line(sale=100, refund=100, sold=1, returned=1)], orders=False)
    rows = _assert_source_only(build({b"orders": (orders,), b"summary": (summary,)}, STORE),
                               [("2026-11", 6)])
    assert "равенства суммы нетто недостаточно" in rows[0]["gap"]
    assert build({b"summary": (summary,)}, STORE)["rows"] == []


def test_agreeing_sku_has_one_signed_reported_amount_and_refs_from_both_forms():
    different_sku = "SYNTH-CONFLICT"
    orders = _sheet([_line(sale=2000, sold=3), _line(refund="1000.25", returned=1),
                     _line(refund="250.25", returned=1),
                     _line(sale=788, refund=788, sold=2, returned=2, sku=different_sku)])
    summary = _sheet([_line(sale=2000, refund="1250.50", sold=3, returned=2),
                      _line(sale=100, refund=100, sold=1, returned=1, sku=different_sku)], orders=False)
    out = build({b"orders": (orders,), b"summary": (summary,)}, STORE)
    grouped, conflict = out["rows"]
    assert grouped["sku"] == SKU
    assert grouped["period"] == "2026-11"
    assert grouped["amount"] == "-1 250,50 ₽"
    assert grouped["amountLabel"] == "Возвраты по формам реализации Ozon (не подтверждение движения денег)"
    assert grouped["refs"] == [
        "Позаказный отчёт о реализации Ozon, 2026-11, строка 7",
        "Позаказный отчёт о реализации Ozon, 2026-11, строка 8",
        "Месячный отчёт о реализации Ozon, 2026-11, строка 6",
    ]
    assert not ({"saleOn", "saleKey", "returnedUnits", "charges"} & grouped.keys())
    assert grouped["key"] != conflict["key"]
    _assert_source_only({"rows": [conflict]}, [("2026-11", 9)])
    assert POSTING not in json.dumps(out)


@pytest.mark.parametrize("summary_options", [{"document": 55}, {"start": 2}, {"control_delta": 1}])
def test_different_document_incomplete_month_or_bad_control_does_not_produce_amount(summary_options):
    lines = [_line(sale=60, refund=30, sold=2, returned=1)]
    orders = _sheet(lines)
    summary = _sheet(lines, orders=False, **summary_options)
    out = build({b"orders": (orders,), b"summary": (summary,)}, STORE)
    assert all("amount" not in row for row in out["rows"])


@pytest.mark.parametrize("returned", [0, 1])
def test_zero_money_never_manufactures_amount_or_units(returned):
    sheet = _sheet([_line(sale=30, sold=1, returned=returned)])
    _assert_source_only(build({b"zero": (sheet,)}, STORE),
                        [("2026-11", 6)] if returned else [])


def test_conflicting_order_versions_and_unbound_store_emit_no_rows():
    sheet = _sheet([_line(refund=30, returned=1)])
    revised = _sheet([_line(refund=40, returned=1)])
    assert build({b"v1": (sheet,), b"v2": (revised,)}, STORE)["rows"] == []
    assert build({b"v1": (sheet,)}, None)["rows"] == []

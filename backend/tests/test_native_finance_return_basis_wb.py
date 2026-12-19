"""Synthetic WB XLSX return evidence, including the browser acceptance bundle."""

import pytest

from tasks.native_finance import wb
from tasks.native_finance.return_basis_wb import build
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_basis_wb import A, B, BUYOUT, MAIN, STORE, weekly
from test_native_finance_sku_fixtures import book


_SKU = 321
_LINK = "synthetic-order-wb-A"
_SALE = ("Продажа", _SKU, 1200, 3, _LINK, 910001, "2026-02-26T23:15:00-03:00")
_FIRST = ("Возврат", _SKU, 360, 1, _LINK, 910002, "2026-03-03")
_SECOND = ("Возврат", _SKU, 355, 1, _LINK, 910003, "2026-03-05")
_STOCK = {"saleOn", "returnedUnits", "saleKey"}


def _detail(doc, span, kind, goods, *, shop=STORE, link_header="Srid", id_header="RRD ID", promo=None):
    campaign = ["ID собственной акции продавца с дополнительной скидкой"] if promo is not None else []
    return book([[wb._REPORT, "Дата начала отчётного периода", "Дата окончания отчётного периода",
                  wb._REPORT_TYPE, "ID магазина", wb._TYPE, wb._REASON, wb._SKU, wb._GOODS,
                  "Количество", link_header, id_header, "Дата продажи", "Вознаграждение Вайлдберриз (ВВ)", *campaign],
                 *[[doc, *span, kind, shop, reason, reason, sku, amount, units, link, operation, when, 73,
                    *([promo[i]] if promo is not None else [])]
                   for i, (reason, sku, amount, units, link, operation, when) in enumerate(goods)]])


def _bundle(sales=(_SALE,), refunds=(_FIRST, _SECOND), *, detail_options=None):
    return (
        weekly(("801", A, MAIN, sum(row[2] for row in sales)),
               ("803", B, MAIN, -sum(row[2] for row in refunds))),
        _detail("801", A, MAIN, sales),
        _detail("803", B, MAIN, refunds, **(detail_options or {})),
    )


def synthetic_partial_refunds_bundle():
    """Return (summary_bytes, original_sale_bytes, return_bytes) for store 7100."""
    return _bundle()


def _project(*files, store=STORE):
    return build({raw: read_xlsx(raw) for raw in dict.fromkeys(files)}, store)


def _replace(row, index, value):
    return (*row[:index], value, *row[index + 1:])


def test_two_cross_week_partial_refunds_exact_amount_date_refs_and_opaque_keys():
    summary, sales, returns = synthetic_partial_refunds_bundle()
    result = _project(summary, sales, returns)
    first, second = result["rows"]
    assert first["key"] != second["key"] and first["saleKey"] == second["saleKey"]
    label = "Удержание WB за возвращённый товар после комиссии WB (не возврат денег покупателю)"
    for row, amount, number in ((first, "−360,00 ₽", 2), (second, "−355,00 ₽", 3)):
        for key in (row["key"], row["saleKey"]):
            assert key.startswith("wb_") and len(key) == 67
        assert row == dict(key=row["key"], sku="321", period="2026-03-02/2026-03-08",
                           amount=amount, amountLabel=label, saleOn="2026-02-26", returnedUnits=1,
                           saleKey=row["saleKey"], refs=[f"Детализация WB № 803, строки {number}",
                                                        "Детализация WB № 801, строки 2"])
    assert _LINK not in str(result) and "91000" not in str(result)
    assert "не означает поступление на склад" in result["note"]
    assert _project(returns, sales, summary, returns, sales, summary) == result


def test_distinct_refunds_can_exhaust_but_cannot_exceed_original_quantity():
    exact = _project(*_bundle(sales=(_replace(_SALE, 3, 2),)))["rows"]
    assert [r["returnedUnits"] for r in exact] == [1, 1]
    excessive = _project(*_bundle(sales=(_replace(_SALE, 3, 1),)))["rows"]
    assert [r["amount"] for r in excessive] == ["−360,00 ₽", "−355,00 ₽"]
    assert all(not (_STOCK & r.keys()) and "превышает" in r["gap"] for r in excessive)


@pytest.mark.parametrize("second", [_FIRST, _replace(_SECOND, 5, 910002), _replace(_SECOND, 5, None)])
def test_duplicate_or_unidentified_return_cannot_hide_a_prior(second):
    first, other = _project(*_bundle(refunds=(_FIRST, second)))["rows"]
    assert first["key"] != other["key"]
    assert all(not (_STOCK & r.keys()) and r["gap"] for r in (first, other))
    assert "amount" not in other
    assert first.get("amount") == ("−360,00 ₽" if second[5] is None else None)


@pytest.mark.parametrize("index,value", [(3, None), (3, "1,5"), (6, None), (6, "2026-02"), (6, "2026-02-20")])
def test_unknown_sale_units_or_actual_date_keeps_only_financial_evidence(index, value):
    rows = _project(*_bundle(sales=(_replace(_SALE, index, value),)))["rows"]
    assert [r["amount"] for r in rows] == ["−360,00 ₽", "−355,00 ₽"]
    assert all(not (_STOCK & r.keys()) and r["gap"] and len(r["refs"]) == 2 for r in rows)


@pytest.mark.parametrize("second", [_replace(_SECOND, 3, None), _replace(_SECOND, 4, None),
                                    _replace(_SECOND, 1, None)])
def test_unclear_prior_blocks_the_linked_cohort(second):
    rows = _project(*_bundle(refunds=(_FIRST, second)))["rows"]
    first = rows[0]
    assert all(not (_STOCK & row.keys()) and row["gap"] for row in rows)
    assert [row["amount"] for row in rows] == (["−360,00 ₽", "−355,00 ₽"] if second[1] else ["−360,00 ₽"])
    assert "накопленное количество" in first["gap"]


@pytest.mark.parametrize("options", [{"link_header": "Номер заказа"}, {"id_header": "№"}])
def test_no_cross_namespace_linkage_or_worksheet_row_as_operation_id(options):
    same = _replace(_FIRST, 2, _SALE[2])  # Matching money is not evidence.
    row, = _project(*_bundle(refunds=(same,), detail_options=options))["rows"]
    assert not (_STOCK & row.keys()) and row["gap"]
    if "link_header" in options:
        assert row["refs"] == ["Детализация WB № 803, строки 2"]
        assert row["amount"] == "−1 200,00 ₽"
    else:
        assert "amount" not in row


def test_no_link_to_equal_money_same_date_different_srid_or_ambiguous_sale():
    same = _replace(_replace(_FIRST, 2, _SALE[2]), 6, _SALE[6])
    row, = _project(*_bundle(refunds=(_replace(same, 4, "synthetic-other-order"),)))["rows"]
    assert row["refs"] == ["Детализация WB № 803, строки 2"] and row["amount"] == "−1 200,00 ₽"
    assert not (_STOCK & row.keys()) and row["gap"]
    another_sale = _replace(_SALE, 5, 910004)
    row, = _project(*_bundle(sales=(_SALE, another_sale), refunds=(same,)))["rows"]
    assert not (_STOCK & row.keys()) and "единственная" in row["gap"]


def test_summary_alone_or_without_original_detail_cannot_attribute_return():
    summary, _, returns = synthetic_partial_refunds_bundle()
    assert _project(summary)["rows"] == []
    rows = _project(summary, returns)["rows"]
    assert [r["amount"] for r in rows] == ["−360,00 ₽", "−355,00 ₽"]
    assert all(len(r["refs"]) == 1 and not (_STOCK & r.keys()) and r["gap"] for r in rows)


def test_missing_detail_in_proven_sale_to_return_window_blocks_stock_fields():
    _, sales, returns = synthetic_partial_refunds_bundle()
    summary = weekly(("801", A, MAIN, 1200), ("802", A, BUYOUT, 1), ("803", B, MAIN, -715))
    rows = _project(summary, sales, returns)["rows"]
    assert [r["amount"] for r in rows] == ["−360,00 ₽", "−355,00 ₽"]
    assert all(r["gap"].endswith("№ 802.") and not (_STOCK & r.keys()) for r in rows)


def test_other_report_type_does_not_link_or_prove_an_unambiguous_prior():
    summary = weekly(("801", A, MAIN, 1200), ("803", B, MAIN, -360), ("804", B, BUYOUT, -355))
    rows = _project(summary, _detail("801", A, MAIN, (_SALE,)), _detail("803", B, MAIN, (_FIRST,)),
                    _detail("804", B, BUYOUT, (_SECOND,)))["rows"]
    first, buyout = rows
    assert "накопленное количество" in first["gap"]
    assert buyout["refs"] == ["Детализация WB № 804, строки 2"]
    assert [r["amount"] for r in rows] == ["−360,00 ₽", "−355,00 ₽"]
    assert all(not (_STOCK & r.keys()) for r in rows)


def test_same_operation_id_reused_in_separate_reports_is_not_distinct():
    third_week = ("2026-03-09", "2026-03-15")
    summary = weekly(("801", A, MAIN, 1200), ("803", B, MAIN, -360), ("805", third_week, MAIN, -360))
    rows = _project(summary, _detail("801", A, MAIN, (_SALE,)), _detail("803", B, MAIN, (_FIRST,)),
                    _detail("805", third_week, MAIN, (_FIRST,)))["rows"]
    assert len({r["key"] for r in rows}) == 2
    assert all("RRD ID" in r["gap"] and not (_STOCK & r.keys()) and "amount" not in r for r in rows)


def test_unknown_goods_amount_cannot_be_filled_from_a_summary():
    summary, sales, _ = synthetic_partial_refunds_bundle()
    result = _project(summary, sales, _detail("803", B, MAIN, (_replace(_FIRST, 2, None), _SECOND)))
    assert result["rows"] == [] and "сумма" in result["note"]


def test_competing_nonidentical_versions_do_not_project():
    summary, sales, refunds = synthetic_partial_refunds_bundle()
    competing = _detail("803", B, MAIN, (_FIRST, _replace(_SECOND, 5, 910004)))
    assert _project(summary, sales, refunds, competing)["rows"] == []


@pytest.mark.parametrize("doc,span,kind,total,shop", [
    ("804", B, MAIN, -360, STORE), ("803", A, MAIN, -360, STORE),
    ("803", B, BUYOUT, -360, STORE), ("803", B, None, -360, STORE),
    ("803", B, MAIN, -361, STORE), ("803", B, MAIN, -360, "7200"),
])
def test_nonmatching_report_number_exact_dates_type_control_or_shop_has_no_rows(doc, span, kind, total, shop):
    summary = weekly(("801", A, MAIN, 1200), ("803", B, MAIN, total))
    sales = _detail("801", A, MAIN, (_SALE,))
    assert _project(summary, sales, _detail(doc, span, kind, (_FIRST,), shop=shop))["rows"] == []


def test_unbound_store_has_no_rows():
    assert _project(*synthetic_partial_refunds_bundle(), store=None)["rows"] == []

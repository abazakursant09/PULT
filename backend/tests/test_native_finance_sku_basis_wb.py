"""Synthetic XLSX regressions for the bound-store WB SKU basis."""

import pytest

from tasks.native_finance import wb
from tasks.native_finance.sku_basis_wb import build
from tasks.native_finance.sku_movement_adapters import _wb_charges
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book


A = ("2026-02-23", "2026-03-01")
B = ("2026-03-02", "2026-03-08")
MAIN, BUYOUT = "Основной", "По выкупам"
STORE = "7100"
DOCS = (("801", A, MAIN, 1500), ("802", A, BUYOUT, 40),
        ("803", B, MAIN, -365), ("804", B, BUYOUT, 100))


def weekly(*docs):
    return book([[wb._REPORT, wb._REPORT_TYPE, "Дата начала", "Дата конца", "Валюта",
                  "Продажа", wb._CONTROL, "Итого к оплате"],
                 *[[doc, kind, *span, "RUB", 9999, total, 9998] for doc, span, kind, total in docs]])


def detail(doc, span, kind, goods, *, shop=STORE, shipping=None, type_preamble=False):
    metadata = [[wb._REPORT_TYPE, kind]] if type_preamble else []
    prefix = [doc, *span, None if type_preamble else kind, shop]
    return book([*metadata,
                 [wb._REPORT, "Дата начала отчётного периода", "Дата окончания отчётного периода",
                  wb._REPORT_TYPE, "ID магазина", wb._TYPE, wb._REASON, wb._SKU, wb._GOODS,
                  "Количество", "Srid", "Вознаграждение Вайлдберриз (ВВ)",
                  "Услуги по доставке товара покупателю"],
                 *[[*prefix, reason, reason, sku, amount, count, srid, 123]
                   for reason, sku, amount, count, srid in goods],
                 *([[*prefix, None, "Логистика", 321, None, None, None, None, shipping]] if shipping else [])])


def project(*raw, store=STORE):
    return build({item: read_xlsx(item) for item in raw}, store)


def four_details():
    return (
        detail(*DOCS[0][:3], [("Продажа", 321, 1200, 2, "return-next-week"),
                              ("Продажа", 322, 300, 3, "keep")], shipping=41),
        detail(*DOCS[1][:3], [("Продажа", 321, 40, 1, "buyout")]),
        detail(*DOCS[2][:3], [("Возврат", 321, 340, 1, "return-next-week"),
                              ("Возврат", 323, 25, 1, None)]),
        detail(*DOCS[3][:3], [("Продажа", 322, 100, 1, "keep-buyout")], type_preamble=True),
    )


def test_post_commission_goods_and_cross_week_returns_not_settlement():
    source = four_details()
    result = project(weekly(*DOCS), *source, source[0])  # Exact replay is one parsed book.
    assert result["period"] == "2026-02-23/2026-03-08"
    first, kept, return_only = result["rows"]
    assert [(r["sku"], r["realization"]) for r in result["rows"]] == [
        ("321", "900,00 ₽"), ("322", "400,00 ₽"), ("323", "−25,00 ₽")]
    assert "после комиссии" in first["realizationLabel"]
    assert first["refs"] == [f"Детализация WB № {doc}, строки 2" for doc in (801, 802, 803)]
    assert kept["retainedUnits"] == 4
    assert "costBlocked" not in kept
    for row in (first, return_only):
        assert "retainedUnits" not in row
        assert "возврат" in row["costBlocked"]
    assert all("platformResult" not in row for row in result["rows"])
    assert "полное распределение" in result["note"]

    # Existing SKU linkage code also refuses this visible delivery fee: the
    # expense has a SKU but no Srid. Neither report payout nor this fee is SKU net.
    sheet, = read_xlsx(source[0])
    head, cols = wb._header(sheet, (wb._TYPE, wb._REASON, wb._GOODS, wb._SKU))
    charges = _wb_charges(sheet, head, cols, {"321", "322"}, "801")
    assert charges.uncovered == 1
    assert not charges.rows


def test_summary_only_and_missing_buyout_report_have_no_sku_rows():
    summary = weekly(*DOCS)
    only = project(summary)
    assert only["period"] is None and only["rows"] == []
    assert all(f"№ {doc}" in only["note"] for doc, *_ in DOCS)
    first, second, third, _ = four_details()
    incomplete = project(summary, first, second, third)
    assert incomplete["period"] is None and incomplete["rows"] == []
    assert incomplete["note"].endswith("№ 804.")


@pytest.mark.parametrize("doc,span,kind,amount,shop", [
    ("999", A, MAIN, 1500, STORE), ("801", B, MAIN, 1500, STORE),
    ("801", A, BUYOUT, 1500, STORE), ("801", A, None, 1500, STORE),
    ("801", (None, None), MAIN, 1500, STORE),
    ("801", A, MAIN, 1499, STORE), ("801", A, MAIN, 1500, "7200"),
])
def test_detail_identity_dates_type_goods_and_store_must_match(doc, span, kind, amount, shop):
    result = project(weekly(DOCS[0]), detail(doc, span, kind, [("Продажа", 321, amount, 1, "x")], shop=shop))
    assert result["period"] is None and result["rows"] == []


@pytest.mark.parametrize("count", [None, "1,5", -2, 0])
def test_missing_or_unreliable_count_does_not_invalidate_money(count):
    details = detail(*DOCS[0][:3], [("Продажа", 321, 1500, count, "x")])
    row, = project(weekly(DOCS[0]), details)["rows"]
    assert row["realization"] == "1 500,00 ₽"
    assert "retainedUnits" not in row and "platformResult" not in row
    assert "количества" in row["costBlocked"]


@pytest.mark.parametrize("goods", [
    [("Продажа", 321, 100, 1, "same"), ("Продажа", 321, 100, 1, "same"),
     ("Возврат", 322, 100, 1, "other")],  # Duplicated sales can still match the net control.
    [("Продажа", 321, 100, 1, "source"), ("Итого", None, 100, None, None)],
    [("Продажа", 321, 150, 1, "source"), ("Возврат", None, 50, 1, "unlinked-sku")],
])
def test_duplicate_subtotal_or_unidentified_goods_cannot_be_allocated(goods):
    assert project(weekly(("801", A, MAIN, 100)), detail("801", A, MAIN, goods))["rows"] == []


def test_competing_versions_and_unbound_store_do_not_project():
    summary = weekly(DOCS[0])
    one = detail(*DOCS[0][:3], [("Продажа", 321, 1500, 1, "source")])
    competing = detail(*DOCS[0][:3], [("Продажа", 321, 1500, 2, "source")])
    assert project(summary, one, competing)["rows"] == []
    assert project(summary, one, store=None)["rows"] == []

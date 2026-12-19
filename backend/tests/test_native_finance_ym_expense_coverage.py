"""Synthetic YM points 12–15: source controls, linkage and expense projections."""
from datetime import date
from decimal import Decimal

import pytest

from tasks.native_finance import explain_ym, note_ym, yandex
from tasks.native_finance.ads_review_ym import ym_ads_review
from tasks.native_finance.logistics_growth_ym import ym_logistics_growth
from tasks.native_finance.promo_funding_ym import ym_promo_funding
from tasks.native_finance.report_preview import build_report_preview
from tasks.native_finance.xlsx import ReportError, read_xlsx
from test_native_finance_sku_fixtures import book, ym_files


STORE = "910703"
APR, MAY = "2026-04", "2026-05"
AS_OF = date(2026, 6, 1)


def _services(month, day, lines, total, *, store=STORE, full=True):
    return book([
        ["Месяц отчета", month], ["По дате оказания услуги"],
        ["Без фильтров" if full else "Фильтры: Доставка"],
        ["ID магазинов", "Услуга", "Дата оказания услуги", "Стоимость услуги",
         "Дата формирования акта", "Номер заказа", "Ваш SKU"],
        *[[store, label, day, amount, day, order, "test-sku"]
          for label, amount, order in lines],
        ["Итого", None, None, total],
    ])


APR_SERVICES = [
    ("Доставка", "80.13", "701"), ("Доставка", "-5.02", "701"),
    ("Обратная логистика", "8.19", "702"), ("Буст продаж", "12.31", "701"),
    ("Подписки", "4.07", "702"),
]
MAY_SERVICES = [
    ("Доставка", "90.24", "703"), ("Доставка", "-3.03", "703"),
    ("Обратная логистика", "10.37", "701"), ("Буст продаж", "15.43", "703"),
    ("Буст показов", "6.11", "703"),
]


def _bundle(**options):
    apr_net, apr_orders, _, may_net, may_orders, _ = ym_files(**options)
    return [apr_net, apr_orders, _services(APR, APR + "-30", APR_SERVICES, "99.68"),
            may_net, may_orders, _services(MAY, MAY + "-03", MAY_SERVICES, "119.12")]


def _parsed(raw):
    sheets = read_xlsx(raw)
    return yandex.parse_workbook(sheets), sheets


def _cents(value):
    if isinstance(value, str):
        value = Decimal(value.replace(" ₽", "").replace("\xa0", "").replace("−", "-").replace(",", "."))
    cents = value * 100
    assert cents == cents.to_integral_value()
    return int(cents)


def test_two_monthly_controls_are_separate_and_byte_replays_do_not_add_money():
    books = _bundle()
    reports = [_parsed(raw)[0] for raw in books]
    assert [(r.format, r.scope, r.external_store_id, _cents(r.total),
             None if r.reported_total is None else _cents(r.reported_total), r.duplicate_rows)
            for r in reports] == [
        ("ym_netting", APR, STORE, 23350, 23350, 1),
        ("ym_orders", None, STORE, 46800, None, 0),
        ("ym_services", APR, STORE, 9968, 9968, 0),
        ("ym_netting", MAY, STORE, -6250, -6250, 0),
        ("ym_orders", None, STORE, 10150, None, 0),
        ("ym_services", MAY, STORE, 11912, 11912, 0),
    ]
    assert [{line["code"]: _cents(line["amount"]) for line in reports[i].statement_lines}
            for i in (0, 3)] == [
        {"ym_transaction_accruals": 25750, "ym_transaction_refunds": 0, "ym_transaction_withholdings": -2400},
        {"ym_transaction_accruals": 8900, "ym_transaction_refunds": -14550, "ym_transaction_withholdings": -600},
    ]
    text = explain_ym.explain(books)
    assert "Изменение сальдо: −296,00 ₽" in text
    assert "Стоимость услуг отдельно — 2026-04: 99,68 ₽; 2026-05: 119,12 ₽. Не вычитать повторно" in text
    replay = [*reversed(books), *books]
    assert explain_ym.explain(replay) == text
    assert note_ym.note(replay) == note_ym.note(books)
    assert build_report_preview("yandex", STORE, replay) == build_report_preview("yandex", STORE, books)


def test_linkage_distinguishes_two_equal_amounts_and_never_promotes_partial_keys():
    books = _bundle()
    apr_pay, apr_order, _, may_pay, may_order, _ = [_parsed(raw)[0] for raw in books]
    assert apr_pay.evidence == apr_order.evidence
    assert [(key, _cents(amount)) for _, key, amount in apr_pay.evidence] == [
        ('["701","test-sku","801","2026-04-30"]', 12350),
        ('["702","test-sku","802","2026-04-30"]', 12350),
    ]
    assert may_pay.evidence == may_order.evidence
    assert [(_cents(amount), key) for _, key, amount in may_pay.evidence] == [
        (8900, '["703","test-sku","803","2026-05-03"]'),
    ]
    linked, _ = note_ym._review(books)
    refund, = [card for card in linked if card["source"] == "ym_netting+ym_orders"]
    assert refund["kind"] == "observation"
    assert _cents(refund["amount"]) == 12350
    assert "31,00 ₽ + 92,50 ₽" in refund["action"]
    assert "частичный возврат на 22,00 ₽" in refund["action"]

    for incomplete in (_bundle(unlinked=True), [books[i] for i in (0, 2, 3, 5)]):
        findings, _ = note_ym._review(incomplete)
        unresolved, = [card for card in findings if card["source"] == "ym_netting+ym_orders"]
        assert unresolved["kind"] == "missing"
        assert unresolved["amount"] == ""


def test_delivery_return_service_and_promo_are_not_proxy_totals_or_missing_zeros():
    books = _bundle()
    result = build_report_preview("yandex", STORE, books)
    assert {row["label"]: (_cents(row["before"]), _cents(row["after"]))
            for row in result["logisticsGrowth"]["rows"]} == {
        "Доставка": (7511, 8721), "Обратная логистика": (819, 1037),
    }
    assert all(len(row["refs"]) == 2 for row in result["logisticsGrowth"]["rows"])
    ads = {row["label"]: row for row in result["adReview"]["rows"]}
    assert set(ads) == {"Буст продаж", "Буст показов"}
    assert (_cents(ads["Буст продаж"]["previous"]), _cents(ads["Буст продаж"]["spent"])) == (1231, 1543)
    assert _cents(ads["Буст показов"]["spent"]) == 611
    assert "previous" not in ads["Буст показов"]
    assert all("retained" not in row for row in ads.values())
    old, new = result["promoFunding"]["rows"]
    assert old["payer"] == "market" and _cents(old["market"]) == 1050 and old["refs"]
    assert new["payer"] == "unknown" and new["refs"] == []
    assert all("seller" not in row for row in (old, new))
    assert "market" not in new


def test_foreign_partial_and_competing_months_are_not_used_as_expense_evidence():
    books = _bundle()
    with pytest.raises(ReportError):
        build_report_preview("yandex", STORE, _bundle(different_store=True))
    with pytest.raises(ReportError):
        note_ym._review(_bundle(different_store=True))
    partial = _services(MAY, MAY + "-03", MAY_SERVICES, "119.12", full=False)
    replacement = _services(MAY, MAY + "-03", MAY_SERVICES[:-1], "113.01")
    for invalid in ([*books[:5], partial], [*books, replacement]):
        with pytest.raises(ReportError):
            note_ym._review(invalid)
    for sources in ([books[2], partial], [books[2], books[5], replacement],
                    [books[2], _services(MAY, MAY + "-03", MAY_SERVICES, "119.12", store="910704")]):
        entries = [_parsed(raw) for raw in sources]
        assert ym_ads_review(entries, period=MAY, store_id=STORE, as_of=AS_OF)["rows"] == []
        assert ym_logistics_growth(entries, period=MAY, store_id=STORE, as_of=AS_OF)["rows"] == []


def test_unscoped_service_upload_does_not_restore_stale_comparison():
    books = _bundle()
    full = build_report_preview("yandex", STORE, books)
    assert full["logisticsGrowth"]["rows"] and full["adReview"]["rows"]
    partial_next = _services("2026-06", "2026-06-03", MAY_SERVICES, "119.12", full=False)
    for selection in ([*books, partial_next], [partial_next, *reversed(books)]):
        guarded = build_report_preview("yandex", STORE, selection)
        for key in ("logisticsGrowth", "adReview"):
            assert guarded[key]["period"] is None
            assert guarded[key]["rows"] == []
            assert "без фильтров" in guarded[key]["emptyAction"]
        assert guarded["promoFunding"] == full["promoFunding"]


def _promo_payment(month, day, event, subsidy, refund, total):
    return book([
        ["Месяц отчета", month], ["По дате транзакции"], ["Без фильтров"],
        ["ID транзакции", "ID магазинов", "Сумма транзакции", "Тип транзакции",
         "Дата транзакции", "Источник транзакции"],
        [event, STORE, subsidy, "Начисление", day, "Компенсация за скидку"],
        [event, STORE, subsidy, "Начисление", day, "Компенсация за скидку"],
        [event + "-r", STORE, refund, "Удержание", day, "Возврат компенсации за скидку"],
        ["Итого", None, total],
    ])


def test_promo_cents_are_signed_deduplicated_and_not_inferred_from_sales():
    apr = _promo_payment(APR, APR + "-30", "promo-apr", "12.17", "2.03", "10.14")
    may = _promo_payment(MAY, MAY + "-03", "promo-may", "23.29", "-4.07", "19.22")
    settlements = [apr, may]
    result = ym_promo_funding(settlements)
    assert [_cents(row["market"]) for row in result["rows"]] == [1217, -203, 2329, -407]
    assert all(row["payer"] == "market" and row["refs"] and "seller" not in row for row in result["rows"])
    subtotals = result["compensationSubtotals"]
    assert [(row["period"], _cents(row["amount"])) for row in subtotals] == [(APR, 1014), (MAY, 1922)]
    assert all(len(row["refs"]) == 2 and row["refs"][0].endswith("строки 5")
               and row["refs"][1].endswith("строки 7") for row in subtotals)
    assert ym_promo_funding([may, apr, apr]) == result


def test_promo_subtotal_rejects_a_one_kopeck_mismatch():
    payment = _promo_payment(MAY, MAY + "-03", "promo-cent", "120.43", "20.05", "100.39")
    result = ym_promo_funding([payment])
    assert "compensationSubtotals" not in result
    assert all(row["payer"] == "unknown" for row in result["rows"])


def test_promo_refuses_same_transactions_claimed_in_two_months():
    apr = _promo_payment(APR, APR + "-30", "promo-repeat", "12.17", "2.03", "10.14")
    may = _promo_payment(MAY, MAY + "-03", "promo-repeat", "23.29", "4.07", "19.22")
    with pytest.raises(ReportError):
        explain_ym.explain([apr, may])
    unresolved, = ym_promo_funding([apr, may])["rows"]
    assert unresolved["payer"] == "unknown"
    assert "market" not in unresolved and "seller" not in unresolved

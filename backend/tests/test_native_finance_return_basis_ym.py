"""Synthetic YM points 12–15; no claims about real reports or stores."""
import re

import pytest

from tasks.native_finance.return_basis_ym import build
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book


STORE = "910733"
APR, MAY = "2026-04", "2026-05"
APR_DAY, MAY_DAY = APR + "-12", MAY + "-14"
BUYER, REFUND = "Платёж покупателя", "Возврат платежа покупателя"


def _event(tx, value, *, order="701", sku="synthetic-alpha", bank="801", bank_day=APR_DAY,
           day=MAY_DAY, kind="Возврат", source=REFUND, store=STORE):
    return [tx, store, value, kind, day, source, order, sku, bank, bank_day]


def _credit(tx="synthetic-credit", *, day=APR_DAY, **fields):
    return _event(tx, "12.35", day=day, kind="Начисление", source=BUYER, **fields)


def _pay(rows, total, month=MAY, *, filters="Без фильтров"):
    return book([
        ["Месяц отчета", month], [filters], ["По дате транзакции"],
        ["ID транзакции", "ID магазинов", "Сумма транзакции", "Тип транзакции",
         "Дата транзакции", "Источник транзакции", "Номер заказа или отгрузки",
         "Ваш SKU", "Номер платежного поручения", "Дата платежного поручения"],
        *rows, *([] if total is None else [["Итого", None, total]]),
    ])


def _position(order="701", sku="synthetic-alpha", bank="801", bank_day=APR_DAY, value="12.35",
              event="synthetic-buyer-event"):
    return [order, STORE, sku, "48.97", "3", bank, bank_day, value, event]


def _orders(*positions):
    return book([
        ["Номер заказа", "ID магазинов", "Ваш SKU", "Цена продажи (за шт.)",
         "Передано в доставку", "Платёж покупателя/Номер платежного поручения",
         "Платёж покупателя/Дата платежного поручения", "Платёж покупателя/Сумма платежа",
         "Платёж покупателя/Идентификатор платежа"],
        *positions,
    ])


def _build(*raws):
    return build({raw: read_xlsx(raw) for raw in dict.fromkeys(raws)}, STORE)


def _assert_row(row, gap_fragment, refs, amount=None, *, linked=False):
    fields = {"key", "sku", "period", "refs", "gap"}
    if amount is not None:
        fields.update({"amount", "amountLabel"})
        expected_label = (
            "Возврат платежа покупателя (связан с исходным платежом)" if linked else
            "Движение по отчёту «О платежах»: возврат платежа покупателя (привязка не подтверждена)"
        )
        assert (row["amount"], row["amountLabel"]) == (amount, expected_label)
    assert set(row) == fields
    assert re.fullmatch(r"[a-f0-9]{64}", row["key"])
    assert gap_fragment in row["gap"]
    assert row["refs"] == refs


_APR_REF = f"«О платежах» {APR}, лист 1, строка 5"
_MAY_REF = f"«О платежах» {MAY}, лист 1, строка 5"
_ORDER_REF = "«По заказам»: совпали реквизиты и сумма исходного платежа"


def test_cross_month_two_equal_partial_refunds_are_distinct_but_never_stock():
    april = _pay([_credit()], "12.35", APR)
    may = _pay([_event("synthetic-return-a", "-2.50"),
                _event("synthetic-return-b", "2.50", kind="Удержание")], "-5.00")
    orders = _orders(_position())
    result = _build(april, may, orders)
    first, second = result["rows"]
    assert first["period"] == second["period"] == MAY
    assert first["sku"] == second["sku"] == "synthetic-alpha"
    assert first["key"] != second["key"]
    _assert_row(first, "Передано в доставку", [_MAY_REF, _APR_REF, _ORDER_REF], "−2,50 ₽", linked=True)
    _assert_row(second, "точную дату продажи", [_MAY_REF[:-1] + "6", _APR_REF, _ORDER_REF],
                "−2,50 ₽", linked=True)
    assert "исторической себестоимости" in result["note"]
    assert _build(orders, may, april) == result


def test_replayed_row_and_book_do_not_add_refund_or_change_its_key():
    credit = _pay([_credit()], "12.35", APR)
    refund = _event("synthetic-replay", "-7.25")
    deduped = _pay([refund], "-7.25")
    replayed = _pay([refund, refund], "-7.25")
    orders = _orders(_position())
    result = _build(credit, replayed, orders, replayed)
    assert result == _build(credit, deduped, orders)
    row, = result["rows"]
    _assert_row(row, "Связь возврата с платежом покупателя подтверждена",
                [_MAY_REF, _APR_REF, _ORDER_REF], "−7,25 ₽", linked=True)


def test_cumulative_excess_vetoes_both_parts_across_months():
    credit = _credit(day=APR + "-01")
    april = _pay([credit, _event("synthetic-early-return", "-6.00", day=APR_DAY)], "6.35", APR)
    may = _pay([_event("synthetic-late-return", "-6.36")], "-6.36")
    first, second = _build(april, may, _orders(_position()))["rows"]
    _assert_row(first, "превышает исходный платёж", [_APR_REF[:-1] + "6"], "−6,00 ₽")
    _assert_row(second, "превышает исходный платёж", [_MAY_REF], "−6,36 ₽")


@pytest.mark.parametrize("override", [
    {"order": "709"}, {"sku": "synthetic-other"}, {"bank": "809"},
    {"bank_day": APR + "-13"}, {"value": "12.34"},
], ids=["order", "sku", "bank", "bank-date", "payment-amount"])
def test_equal_amounts_do_not_rescue_missing_exact_corroboration(override):
    april = _pay([_credit(), _credit("synthetic-equal-credit", order="702", bank="802")], "24.70", APR)
    may = _pay([_event("synthetic-unlinked", "-12.35")], "-12.35")
    orders = _orders(_position(**override), _position(order="702", bank="802", event="synthetic-equal-event"))
    row, = _build(april, may, orders)["rows"]
    _assert_row(row, "Не подтверждена связь", [_MAY_REF], "−12,35 ₽")


def test_order_buyer_id_does_not_join_to_payment_transaction_id():
    april = _pay([_credit()], "12.35", APR)
    may = _pay([_event("synthetic-refund", "-12.35")], "-12.35")
    orders = _orders(_position(bank="809", event="synthetic-credit"))
    row, = _build(april, may, orders)["rows"]
    _assert_row(row, "Не подтверждена связь", [_MAY_REF], "−12,35 ₽")


def test_expense_and_promo_reversal_stay_separate_and_unknown_has_no_money():
    april = _pay([_credit()], "12.35", APR)
    may = _pay([
        _event("synthetic-return", "-2.50"),
        _event("synthetic-promo", "-2.50", source="Возврат компенсации за скидку"),
        _event("synthetic-fee", "2.50", source="Оплата услуг Маркета", kind="Удержание"),
        _event("synthetic-unknown", "-2.50", source="Синтетический неизвестный источник"),
    ], "-10.00")
    buyer, promotion, expense, unknown = _build(april, may, _orders(_position()))["rows"]
    _assert_row(buyer, "не подтверждают точную дату", [_MAY_REF, _APR_REF, _ORDER_REF],
                "−2,50 ₽", linked=True)
    for row, label, line in ((promotion, "Возврат компенсации за скидку", 6),
                             (expense, "Удержание за услуги Маркета", 7)):
        charge, = row.pop("charges")
        refs = [f"«О платежах» {MAY}, лист 1, строка {line}"]
        assert charge == {"label": label, "amount": "−2,50 ₽", "refs": refs}
        _assert_row(row, "Связь удержания с возвратом товара не подтверждена", refs)
    _assert_row(unknown, "Нет подтверждённого основания", [_MAY_REF[:-1] + "8"])


def test_ambiguous_transaction_id_has_no_amount_but_missing_sku_keeps_movement():
    april = _pay([_credit()], "12.35", APR)
    may = _pay([_event("synthetic-a,synthetic-b", "-2.50"),
                _event("synthetic-no-sku", "-1.00", sku=None)], "-3.50")
    invalid, missing_sku = _build(april, may, _orders(_position()))["rows"]
    assert missing_sku["sku"] == "SKU не подтверждён"
    _assert_row(invalid, "Не подтверждена связь", [_MAY_REF])
    _assert_row(missing_sku, "Не подтверждена связь", [_MAY_REF[:-1] + "6"], "−1,00 ₽")


def test_transaction_id_repeated_in_another_month_rejects_projection():
    april = _pay([_credit("synthetic-repeat")], "12.35", APR)
    may = _pay([_event("synthetic-repeat", "-2.50")], "-2.50")
    assert _build(april, may, _orders(_position())) == {
        "note": "Одна транзакция заявлена в разных месяцах.", "rows": [],
    }


def test_control_scope_and_store_are_vetoes():
    refund = _event("synthetic-return", "-2.50")
    controlled = _pay([refund], "-2.50")
    orders = _orders(_position())
    for unproven in [
        [_pay([refund], None)], [_pay([refund], "-2.51")],
        [_pay([refund], "-2.50", filters="Фильтры: synthetic-alpha")],
        [controlled, _pay([_event("synthetic-alt", "-2.50")], "-2.50")],
        [_pay([_event("synthetic-foreign", "-2.50", store="910734")], "-2.50")],
        [_pay([refund, _event("synthetic-return", "-2.51")], "-2.50")],
    ]:
        result = _build(orders, *unproven)
        assert result["rows"] == [] and result["note"]


def test_repeated_order_item_with_different_bank_prevents_link():
    april = _pay([_credit()], "12.35", APR)
    may = _pay([_event("synthetic-return", "-2.50")], "-2.50")
    row, = _build(april, may, _orders(_position()), _orders(_position(bank="809")))["rows"]
    _assert_row(row, "Не подтверждена связь", [_MAY_REF], "−2,50 ₽")


def test_refund_before_exactly_matched_payment_is_not_linked():
    may = _pay([_event("synthetic-return", "-2.50"), _credit(day=MAY + "-15")], "9.85")
    row, = _build(may, _orders(_position()))["rows"]
    _assert_row(row, "Не подтверждена связь", [_MAY_REF], "−2,50 ₽")

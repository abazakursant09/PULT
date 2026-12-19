"""Synthetic YM points 12–15: no real report or store validation."""
from decimal import Decimal

import pytest

from tasks.native_finance.sku_basis_ym import build
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book, ym_files


STORE = "910703"
APR, MAY = "2026-04", "2026-05"
DAY = MAY + "-03"
BUYER = "Платеж покупателя"
RETURN = "Возврат платежа покупателя"


def _cents(text):
    value = Decimal(text.removesuffix(" ₽").replace("−", "-").replace(",", ".")) * 100
    assert value == value.to_integral_value()
    return int(value)


def _parsed(*raws):
    return {raw: read_xlsx(raw) for raw in dict.fromkeys(raws)}


def _event(tx, amount, order="701", sku="alpha", bank="801", bank_day=DAY, *,
           kind="Начисление", source=BUYER, day=DAY, store=STORE):
    return [tx, store, amount, kind, day, source, order, sku, bank, bank_day]


def _pay(rows, total, *, month=MAY, filters="Без фильтров"):
    return book([
        ["Месяц отчета", month], [filters], ["По дате транзакции"],
        ["ID транзакции", "ID магазинов", "Сумма транзакции", "Тип транзакции",
         "Дата транзакции", "Источник транзакции", "Номер заказа или отгрузки",
         "Ваш SKU", "Номер платежного поручения", "Дата платежного поручения"],
        *rows, *([] if total is None else [["Итого", None, total]]),
    ])


def _position(order="701", sku="alpha", bank="801", amount="12.35", bank_day=DAY, store=STORE):
    return [order, store, sku, "48.97", "3", bank, amount, bank_day]


def _orders(*positions):
    return book([
        ["Номер заказа", "ID магазинов", "Ваш SKU", "Цена продажи (за шт.)",
         "Передано в доставку", "Платёж покупателя/Номер платежного поручения",
         "Платёж покупателя/Сумма платежа", "Платёж покупателя/Дата платежного поручения"],
        *positions,
    ])


def _rows(result):
    return {row["sku"]: _cents(row["realization"]) for row in result["rows"]}


def test_prior_payment_proves_split_refund_but_is_not_counted_in_latest_period():
    april, april_orders, april_services, may, may_orders, may_services = ym_files()
    combined = [april, april_orders, april_services, may, may_orders, may_services]
    result = build(_parsed(*combined), STORE)
    assert result["period"] == MAY
    assert _rows(result) == {"test-sku": -5650}
    row, = result["rows"]
    assert sum(APR in ref for ref in row["refs"]) == 2  # equal original payments, different keys
    assert sum(MAY in ref for ref in row["refs"]) == 4  # one sale and three reversal entries
    assert "platformResult" not in row and "retainedUnits" not in row
    assert row["missing"] and "Передано в доставку" in row["costBlocked"]
    assert "расходов по SKU" in result["note"]
    assert build(_parsed(*reversed(combined), *combined), STORE) == result


def test_exact_same_month_return_and_separate_compensation_service_rows():
    sale = _event("s1", "12.35")
    payment = _pay([
        sale, sale,
        _event("r1", "-0.29", kind="Возврат", source=RETURN),
        _event("d1", "1.53", source="Компенсация за скидку"),
        _event("d2", "-0.17", kind="Возврат", source="Возврат компенсации за скидку"),
        _event("fee", "-3.16", None, None, None, None, kind="Удержание", source="Оплата услуг Маркета"),
    ], "10.26")
    result = build(_parsed(payment, _orders(_position())), STORE)
    assert _rows(result) == {"alpha": 1206}
    assert len(result["rows"][0]["refs"]) == 3  # sale, buyer reversal, order corroboration
    assert "platformResult" not in result["rows"][0]
    assert "retainedUnits" not in result["rows"][0]


@pytest.mark.parametrize("bad_position", [
    _position(order="709"),
    _position(sku="ALPHA"),
    _position(bank="809"),
    _position(bank_day=MAY + "-04"),
    _position(amount="12.34"),
])
def test_equal_amount_or_partial_key_cannot_supply_corroboration(bad_position):
    payment = _pay([_event("s1", "12.35"), _event("s2", "12.35", "702", "beta", "802")], "24.70")
    orders = _orders(bad_position, _position("702", "beta", "802"))
    result = build(_parsed(payment, orders), STORE)
    assert _rows(result) == {"beta": 1235}
    assert "Часть SKU не показана" in result["note"]
    assert "retainedUnits" not in result["rows"][0]  # No returns is not sold-unit evidence.


@pytest.mark.parametrize(("sku", "bank", "return_amount", "expected"), [
    ("alpha", "809", "-0.01", {"beta": 2001}),  # wrong bank on otherwise exact key
    ("alpha", "801", "-12.36", {"beta": 2001}),  # reversal exceeds payment
    (None, "801", "-0.01", {}),  # cannot isolate the affected SKU
])
def test_unproven_return_never_leaves_a_gross_amount_visible(sku, bank, return_amount, expected):
    control = str(Decimal("32.36") + Decimal(return_amount))
    payment = _pay([
        _event("s1", "12.35"),
        _event("s2", "20.01", "702", "beta", "802"),
        _event("r1", return_amount, sku=sku, bank=bank, kind="Возврат", source=RETURN),
    ], control)
    orders = _orders(_position(), _position("702", "beta", "802", "20.01"))
    assert _rows(build(_parsed(payment, orders), STORE)) == expected


@pytest.mark.parametrize("problem", ["uncontrolled", "filtered", "conflict", "foreign", "overlap"])
def test_report_scope_and_document_version_vetoes(problem):
    row = _event("s1", "12.35")
    payment, orders = _pay([row], "12.35"), _orders(_position())
    raws = {
        "uncontrolled": [orders, _pay([row], None)],
        "filtered": [orders, _pay([row], "12.35", filters="Фильтры: alpha")],
        "conflict": [payment, orders, _pay([_event("s2", "12.35")], "12.35")],
        "foreign": [payment, _orders(_position(store="910704"))],
        "overlap": [payment, orders, _orders(_position(bank="809"))],
    }[problem]
    result = build(_parsed(*raws), STORE)
    assert result["rows"] == [] and result["note"]

"""Synthetic XLSX only: strict Ozon admission before any money projections."""
import pytest

from tasks.native_finance.native_intake import build_configured_intake_preview
from tasks.native_finance.xlsx import ReportError
from test_history203 import book
from test_ozon81 import full81


def september():
    return [
        ["Период: с 01.09.2026 по 30.09.2026"], ["ID магазина", "7100"],
        ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
         "Сумма итого, руб.", "SKU", "Название товара", "Количество"],
        ["091", "2026-09-01", "Продажи", "Выручка", 500, 42, "Тестовый товар", 5],
        ["092", "2026-09-02", "Вознаграждение Ozon", "Комиссия за продажу", -30, 42, "Тестовый товар"],
        ["093", "2026-09-03", "Услуги доставки", "Логистика", -40, 42, "Тестовый товар"],
        ["094", "2026-09-04", "Продвижение и реклама", "Оплата за клик", -10, 42, "Тестовый товар"],
    ]


def preview(*files):
    return build_configured_intake_preview("ozon", "7100", [*files, full81()[1]], "auto", reviewed_path=None)


@pytest.mark.parametrize("index", [3, 4, 5, 6])
def test_ambiguous_booking_stops_preview(index):
    rows = september()
    with pytest.raises(ReportError, match="различить начисления Ozon"):
        preview(book(rows + [rows[index]]))


@pytest.mark.parametrize("amount", ["500,00", 501])
def test_representation_or_changed_amount_is_not_a_new_operation(amount):
    rows = september()
    rows.append([" 091 ", "01.09.2026", " продажи ", "ВЫРУЧКА", amount, "42", "Иное имя", 5])
    with pytest.raises(ReportError, match="различить начисления Ozon"):
        preview(book(rows))


def test_same_upload_counted_once_and_repacked_overlap_blocked():
    rows = september()
    raw = book(rows)
    assert [r["net"] for r in preview(raw, raw)["native81"]] == [42000, 40000]
    with pytest.raises(ReportError, match="различить начисления Ozon"):
        preview(raw, book(rows[:3] + rows[3:][::-1]))


@pytest.mark.parametrize("field,value", [(0, "93"), (1, "2026-09-05"), (8, "B"), (9, "Y")])
def test_equal_charges_with_distinct_evidence_are_both_counted(field, value):
    rows = september()
    rows[2].extend(["Номер отправления", "ID операции"])
    rows[5].extend([None, "A", "X"])
    second = rows[5].copy()
    second[field] = value
    assert [r["net"] for r in preview(book(rows + [second]))["native81"]] == [38000, 40000]


def test_shared_reference_and_date_do_not_merge_services():
    rows = september()
    for row in rows[4:]:
        row[:2] = rows[3][:2]
    assert [r["net"] for r in preview(book(rows))["native81"]] == [42000, 40000]


def test_ambiguous_refund_is_not_subtracted_twice():
    rows = september()
    refund = ["095", "2026-09-05", "Возвраты", "Возврат выручки", -100, 42, "Тестовый товар", 1]
    with pytest.raises(ReportError, match="различить начисления Ozon"):
        preview(book(rows + [refund, refund]))


@pytest.mark.parametrize("column,a,b", [
    ("ID операции", "X", None),
    ("ID операции", None, "X"),
    ("ID операции", "X", "X"),
    ("Тип ID начисления", "Отправление", "ОТПРАВЛЕНИЕ"),
])
def test_missing_or_reformatted_evidence_is_not_a_split(column, a, b):
    rows = september()
    rows[2].append(column)
    rows[5].extend([None, a])
    raw = book(rows + [rows[5][:-1] + [b]])
    with pytest.raises(ReportError, match="различить начисления Ozon"):
        preview(raw)


@pytest.mark.parametrize("column", ["Номер заказа", "ID кампании", "ID операции"])
def test_split_with_distinct_shared_identifier_and_sparse_shipment(column):
    from decimal import Decimal
    from tasks.native_finance.ozon import reconcile_accruals
    from tasks.native_finance.xlsx import read_xlsx

    rows = september()
    rows[2].extend([column, "Номер отправления"])
    rows[5].extend([None, "A", "S"])
    raw = book(rows + [rows[5][:8] + ["B", None]])
    assert reconcile_accruals(read_xlsx(raw)[0]).total == Decimal("380.00")
    assert [r["net"] for r in preview(raw)["native81"]] == [38000, 40000]


def test_same_reference_different_declared_namespaces():
    rows = september()
    rows[2].append("Тип идентификатора начисления")
    rows[5].extend([None, "Отправление"])
    rows.append(rows[5][:8] + ["Заказ"])
    assert [r["net"] for r in preview(book(rows))["native81"]] == [38000, 40000]

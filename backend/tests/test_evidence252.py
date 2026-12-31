"""Synthetic XLSX only. Extended layouts are not verified marketplace exports."""
import pytest

from tasks.native_finance.evidence252 import extract
from test_native_finance_sku_fixtures import book
from test_owner_pulse import reports


PERIOD = "2026-07-01/2026-07-31"
EMPTY = {"routes256": [], "quality247": {}}
# Synthetic extensions of the accrual fixture: all route dimensions on one row.
OZ = ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
      "Сумма итого, руб.", "SKU", "Номер отправления", "Название склада",
      "Регион доставки", "Количество"]
ROW = ["c1", "2026-07-01", "Услуги доставки", "Логистика", "-12.35", 42, "P1", "А", "Б", 3]
# Synthetic review form; neither a low rating nor a comment proves an issue.
REVIEW = ["ID отзыва", "Дата отзыва", "SKU", "Оценка", "Недостатки", "Комментарий"]
ISSUE = ["r1", "2026-07-31", 42, 2, "Не хватает крепления", "Тест"]


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_admitted_financial_fixtures_have_no_complete_route_or_review(market):
    files, periods = reports(market)
    assert extract(market, files, periods) == EMPTY


def test_synthetic_same_row_total_and_explicit_review():
    files = [book([["Начисления"], OZ, ROW]), book([REVIEW, ISSUE])]
    expected = {
        "routes256": [dict(sku="42", period=PERIOD, order="P1", warehouse="А", region="Б",
                           qty=3, delivery=1235, ref="Файл 1, лист 1, строка 3")],
        "quality247": {"42": {"reviews": [
            dict(id="r1", date="2026-07-31", rating=2, issue="Не хватает крепления",
                 ref="Файл 2, лист 1, строка 2")
        ]}},
    }
    assert extract("ozon", files, [PERIOD]) == expected
    assert extract("ozon", files, PERIOD + ",2026-08-01/2026-08-31") == expected
    assert extract("ozon", files, [PERIOD, PERIOD]) == EMPTY
    assert extract("wildberries", files, PERIOD) == EMPTY


@pytest.mark.parametrize("col,value", [
    (0, None), (1, "2026-08-01"), (3, "Обратная логистика"), (4, 12),
    (4, 0), (4, "-1.234"), (6, None), (7, ""), (8, None), (9, 1.5),
])
def test_synthetic_insufficient_charge(col, value):
    row = ROW.copy()
    row[col] = value
    assert extract("ozon", [book([OZ, row])], PERIOD) == EMPTY


def test_synthetic_collisions_across_files_and_ambiguous_headers():
    other = ROW.copy()
    other[6] = "P2"
    files = [book([OZ, ROW]), book([OZ, other]), book([REVIEW, ISSUE, ISSUE])]
    assert extract("ozon", files, PERIOD) == EMPTY
    assert extract("ozon", [book([OZ, ROW, ["c2", *ROW[1:]]])], PERIOD) == EMPTY
    assert extract("ozon", [book([OZ + ["SKU"], ROW])], PERIOD) == EMPTY


@pytest.mark.parametrize("issue", [None, "Нет", "Не выявлено", "—"])
def test_synthetic_no_issue_from_rating_or_comment(issue):
    assert extract("ozon", [book([REVIEW, [*ISSUE[:4], issue, "Комментарий"]])], PERIOD) == EMPTY


def test_synthetic_wb_and_yandex_extensions():
    wb = book([
        ["Код номенклатуры", "Srid", "Дата начисления логистики",
         "Услуги по доставке товара покупателю", "Склад", "Регион",
         "Обоснование для оплаты", "RRD ID", "Валюта", "Количество"],
        [321, "x-1", "2026-07-10", "3,01", "А", "Б", "Логистика", 123, "RUB", 2],
    ])
    ym = book([
        ["Ваш SKU", "Номер заказа", "Информация об услуге/Дата оказания услуги",
         "Информация об услуге/Стоимость услуги", "Склад", "Регион доставки",
         "Информация об услуге/Услуга", "Количество"],
        ["001", "x-2", "2026-07-10", 5, "А", "Б", "Доставка", 2],
    ])
    assert extract("wildberries", [wb], PERIOD)["routes256"][0]["delivery"] == 301
    assert extract("yandex", [ym], PERIOD)["routes256"][0]["sku"] == "001"

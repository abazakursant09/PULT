from tasks.native_finance.wb218 import extract
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book


HEADER = [
    "Номер отчёта", "ID магазина", "Валюта", "Тип документа", "Обоснование для оплаты",
    "Код номенклатуры", "К перечислению Продавцу за реализованный товар",
    "Удержания", "Виды логистики, штрафов и корректировок", "RRD ID", "Srid",
    "Общая сумма штрафов", "Компенсация скидки по программе лояльности",
]
PREFIX = ["501", "7100", "RUB"]
CREDIT = [*PREFIX, None, "Удержание", 321, None, "-12.34", "Компенсация ущерба", 901, "order"]


def sample218():
    return [book([
        HEADER,
        [*PREFIX, "Продажа", "Продажа", 321, 100, None, None, 900, "order", None, 10],
        CREDIT,
        [*PREFIX, None, "Удержание", 321, None, "3.05", "Компенсация ущерба", 902, "order"],
        [*PREFIX, None, "Удержание", None, None, None, None, None, "order", "0.01"],
    ])]


def test_direct_extraction():
    books = {raw: read_xlsx(raw) for raw in sample218()}
    payment, debit, penalty = extract(books, {}, "7100")
    assert payment == dict(kind="payment", amount=1234, id="901", case=None, sku="321",
                           parent=None, ref="WB · файл 1, лист 1, строка 3",
                           label="Компенсация ущерба")
    assert (debit["kind"], debit["amount"], debit["id"]) == ("review", 305, "902")
    assert debit["parent"] is debit["case"] is None
    assert penalty == dict(kind="review", amount=1, id=None, case=None, sku=None,
                           parent=None, ref="WB · файл 1, лист 1, строка 5",
                           label="Общая сумма штрафов")
    assert extract(books, {}, "7200") == []
    assert extract(books, {"intake": {"market": "ozon"}}, "7100") == []


def test_repeated_operation_is_not_two_confirmed_payments():
    raw = book([HEADER, CREDIT, CREDIT])
    rows = extract({raw: read_xlsx(raw)}, {}, "7100")
    assert len(rows) == 2
    assert all(row["id"] is None and row["kind"] == "review" for row in rows)


def test_summary_fine_without_operation_or_sku():
    raw = book([
        ["Номер отчёта", "Тип отчёта", "К перечислению за товар", "Общая сумма штрафов"],
        ["501", "Основной", 100, "7.50"],
    ])
    clue, = extract({raw: read_xlsx(raw)}, {}, "7100")
    assert clue["kind"] == "review" and clue["amount"] == 750
    assert clue["id"] is clue["sku"] is clue["case"] is clue["parent"] is None

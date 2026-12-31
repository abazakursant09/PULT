from tasks.native_finance.wb220 import extract
from test_native_finance_sku_fixtures import book
from test_selfservice import read
from test_wb219 import sample219


HEADER = ["ID магазина", "Srid", "Код номенклатуры", "RRD ID", "Тип документа",
          "Количество", "Дата возврата", "Валюта", "Обоснование для оплаты",
          "Виды логистики, штрафов и корректировок", "Удержания"]
STOCK = "Оприходование возврата на склад"


def sample(store, order, sku) -> bytes:
    return book([HEADER, [store, order, sku, "9001", STOCK, 1]])


def test_join_wb219():
    docs = sample219()
    row = read("wildberries", docs)["returns219"][0]
    raw = sample("7100", row["order"], row["sku"])
    assert extract(raw, "7100") == [
        dict(order=row["order"], sku=row["sku"], id="9001", kind="stock",
             value=1, ref="WB · лист 1, строка 2")
    ]
    assert extract(raw, "other") == []
    assert all(extract(doc, "7100") is None for doc in docs)


def test_physical_line_and_explicit_date():
    raw = book([["WB"], HEADER, ["7100", "x", 321, 11, STOCK, 2, "2024-02-01"]])
    event, = extract(raw, "7100")
    assert event["returned"] == "2024-02-01"
    assert event["value"] == 2 and event["ref"].endswith("строка 3")
    assert "due" not in event and "asof" not in event


def test_no_inferred_stock_or_identity():
    assert extract(book([["Прочее"]]), "7100") is None
    for row in [["7100", "x", 321, 11, "Возврат", 1],
                ["7100", "x", 321, 11, STOCK, -1],
                ["7100", "x", 321, None, STOCK, 1],
                ["7100", 123, 321, 11, STOCK, 1],
                [None, "x", 321, 11, STOCK, 1]]:
        assert extract(book([HEADER, row]), "7100") == []


def test_only_explicit_ruble_compensation_and_reversal():
    def line(op, label, amount, currency="RUB"):
        return ["7100", "x", 321, op, None, None, None, currency, "Удержание", label, amount]

    raw = book([HEADER, line(1, "Компенсация ущерба", "-12.34"),
                line(2, "Компенсация ущерба", "3.05"),
                line(3, "Сторно компенсации", "1.05"),
                line(4, "Компенсация ущерба", "-8", "USD")])
    assert [(e["id"], e["kind"], e["value"]) for e in extract(raw, "7100")] == [
        ("1", "payment", 1234), ("3", "reversal", 105)]

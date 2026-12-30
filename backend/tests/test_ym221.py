from tasks.native_finance.ym220 import extract
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book
from test_ym220 import _movement


# Self-described synthetic columns, not a verified marketplace template.
HEADER = ["ID магазинов", "Номер заказа", "Ваш SKU", "Номер возврата",
          "Возврат или невыкуп", "Количество, шт."]
ROW = ["910703", "703", "test-sku", "901", "Возврат", 1]


def test_unmarked_is_review_only():
    raw = book([["Движение товара"], HEADER, ROW])
    expected = [dict(kind="tracking", order="703", sku="test-sku", value=1,
                     ref="Лист 1, строка 3")]
    assert extract(raw, "910703") == expected
    assert extract(raw, "910703", read_xlsx(raw)) == expected
    assert extract(raw, "910704") == []


def test_reject_whole_mixed_or_ambiguous_register():
    for bad in (ROW, [*ROW[:3], "902", "Невыкуп", 1],
                ["910704", *ROW[1:3], "902", "Возврат", 1],
                [*ROW[:3], "902", "Возврат", 0], [*ROW, "лишнее"]):
        assert extract(book([["Движение товара"], HEADER, ROW, bad]), "910703") == []
        assert extract(_movement(ROW, bad), "910703") == []


def test_no_tracking_from_storage_or_ambiguous_headers():
    assert extract(book([["Хранение невыкупов и возвратов"], HEADER, ROW]), "910703") is None
    for header in (HEADER[:-1], [*HEADER, "Ваш SKU"]):
        assert extract(book([["Движение товара"], header, ROW]), "910703") == []

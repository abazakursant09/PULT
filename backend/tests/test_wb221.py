from tasks.native_finance.wb220 import extract
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book
from test_wb219 import sample219


HEADER = ["ID магазина", "Тип документа", "Обоснование для оплаты",
          "Код номенклатуры", "Srid", "Количество", "RRD ID"]
ROW = ["7100", "Возврат", "Возврат", 321, "synthetic-501", 2, 1501]


def test_return_is_tracking_only():
    assert extract(book([HEADER, ROW]), "7100") == [
        dict(kind="tracking", order="synthetic-501", sku="321", value=2,
             ref="WB · лист 1, строка 2")
    ]


def test_no_partial_admission_of_mixed_or_invalid_rows():
    for index, value in enumerate(["7200", "Продажа", None, 0, 501, -1, None]):
        bad = ROW.copy()
        bad[-1] = 1502
        bad[index] = value
        assert extract(book([HEADER, ROW, bad]), "7100") == []
    assert extract(book([HEADER, ROW, ROW]), "7100") == []
    assert extract(book([["Другой документ"], HEADER, ROW]), "7100") == []


def test_unrelated_sheets_in_either_order():
    supplemental = read_xlsx(book([HEADER, ROW]))
    financial = read_xlsx(sample219()[1])
    for sheets in (financial + supplemental, supplemental + financial):
        assert extract(b"", "7100", sheets=sheets) == []

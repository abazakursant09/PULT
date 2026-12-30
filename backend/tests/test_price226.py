import pytest

from tasks.native_finance.price226 import parse
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book


HEADER = ["Поставщик", "Артикул поставщика", "Ед. изм.", "Цена, руб.", "Количество от"]
ROW = ["Север", "0007", "шт.", 12.35, 1]


def sample(rows):
    return book([HEADER, *rows])


def test_tiers_and_repeats():
    rows = parse(read_xlsx(sample([ROW, ROW, [*ROW[:3], 10, 50]])))
    assert rows == [
        dict(supplier="Север", article="0007", unit="шт.", price=1235, minimum=1,
             ref="Лист 1, строка 2"),
        dict(supplier="Север", article="0007", unit="шт.", price=1000, minimum=50,
             ref="Лист 1, строка 4"),
    ]


def test_reordered_headers_currency_and_default():
    raw = book([["Прайс"], ["Артикул", "Цена", "Валюта", "Единица измерения", "Контрагент"],
                ["004", "12,01", "RUB", "кг", "Юг"]])
    assert parse(read_xlsx(raw)) == [
        dict(supplier="Юг", article="004", price=1201, minimum=1, unit="кг",
             ref="Лист 1, строка 3")]


def test_unknown_and_recognized_empty():
    assert parse(read_xlsx(book([HEADER, ROW],[["Финансовый отчёт"]]))) == []
    assert parse(read_xlsx(book([["Другое"], ["Артикул", "Описание"]]))) is None
    assert parse(read_xlsx(sample([]))) == []
    assert parse(read_xlsx(book([[*HEADER[:3], "Цена (₽)"], ROW[:4]])))[0]["minimum"] == 1


@pytest.mark.parametrize("header", [
    HEADER + ["Цена RUB"], HEADER + ["Артикул"], HEADER + ["Валюта"],
    [*HEADER[:3], "Цена USD"], [*HEADER[:3], "Цена"], HEADER[1:],
])
def test_ambiguous_or_unsupported(header):
    assert parse(read_xlsx(book([header, ROW + ["EUR"]]))) == []


@pytest.mark.parametrize("bad", [
    [None, *ROW[1:]], ["—", *ROW[1:]], ["Юг", None, *ROW[2:]],
    [*ROW[:3], 13, 1], [*ROW[:3], 12.345, 2], [*ROW[:3], 0, 2],
    [*ROW[:4], 0], [*ROW[:4], 2.5], [*ROW[:4], "1_0"],
])
def test_invalid_row_rejects_whole_sheet(bad):
    assert parse(read_xlsx(sample([ROW, bad]))) == []

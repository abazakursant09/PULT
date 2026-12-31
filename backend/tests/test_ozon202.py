"""Synthetic model only: no claim about Ozon's current export layout."""
import pytest

from tasks.native_finance.ozon202 import parse, parse_history
from tasks.native_finance.xlsx import ReportError, read_xlsx
from test_native_finance_sku_fixtures import book


def _rows():
    return [["Остатки на складах Ozon"], ["ID магазина", "7100"],
            ["Дата остатков", "2026-10-31"],
            ["SKU", "Склад", "Доступно к продаже", "В резерве", "В пути"],
            [42, "Склад А", 12, 3, 5], [42, "Склад Б", 0, None, None]]


def sample():
    return book(_rows())


def test_snapshot():
    sheets = read_xlsx(sample())
    rows = parse(sheets + sheets, "7100")
    assert len(rows) == 2
    assert rows[0] == dict(sku="42", warehouse="Склад А", date="2026-10-31",
                           available=12, reserved=3, incoming=5, ref="Лист 1 · строка 5")
    assert rows[1]["available"] == 0
    assert rows[1]["reserved"] is rows[1]["incoming"] is None
    assert not ({"sold", "days"} & rows[0].keys())


def test_minimal_and_unrelated():
    rows = _rows()
    rows[2][1] = "31.10.2026"
    result = parse(read_xlsx(book([r[:3] for r in rows])), "7100")
    assert result[0]["reserved"] is result[0]["incoming"] is None
    assert parse(read_xlsx(book([["SKU", "Количество"], [42, 3]])), "7100") is None


@pytest.mark.parametrize("i,j,value", [(1, 1, None), (1, 1, "7101"), (2, 1, None),
                                        (2, 1, "2026-02-30"), (3, 4, "SKU"),
                                        (4, 2, None), (4, 2, -1), (4, 3, 1.5),
                                        (4, 4, -1), (5, 1, "Склад А")])
def test_invalid_snapshot(i, j, value):
    rows = _rows()
    rows[i][j] = value
    with pytest.raises(ReportError):
        parse(read_xlsx(book(rows)), "7100")


def test_cross_sheet_dates():
    rows = _rows()
    rows[2][1] = "2026-10-30"
    with pytest.raises(ReportError):
        parse(read_xlsx(book(_rows(), rows)), "7100")


def test_history_orders_dates_without_summing_or_carrying_stock():
    earlier = _rows()
    earlier[2][1] = "30.10.2026"
    earlier[4][2] = 17
    earlier.pop()
    sheets = read_xlsx(book(_rows(), earlier, _rows()))
    rows = parse_history(sheets, "7100")
    assert [(r["date"], r["warehouse"], r["available"]) for r in rows] == [
        ("2026-10-30", "Склад А", 17), ("2026-10-31", "Склад А", 12),
        ("2026-10-31", "Склад Б", 0)]
    assert rows[0]["ref"] == "Лист 2 · строка 5"
    assert rows[1:] == parse(read_xlsx(sample()), "7100")
    with pytest.raises(ReportError):
        parse(sheets, "7100")


@pytest.mark.parametrize("case", ["shop", "dates", "missing", "available", "reserved", "incoming"])
def test_history_rejects_conflict_in_any_sheet(case):
    other = _rows()
    if case == "shop":
        other[1][1] = "7101"
        other[2][1] = "2026-11-01"
    elif case == "dates":
        other.insert(3, ["Дата остатков", "2026-11-01"])
    elif case == "missing":
        other.pop(2)
    else:
        other[2][1] = "31.10.2026"
        other[4][1] = "склад а"
        other[4][{"available": 2, "reserved": 3, "incoming": 4}[case]] = 0
    with pytest.raises(ReportError):
        parse_history(read_xlsx(book(_rows(), other)), "7100")


@pytest.mark.parametrize("reader", [parse, parse_history])
def test_only_descriptive_columns_are_ignored(reader):
    rows = _rows()
    for row, name in zip(rows[3:], ["Название товара", "Пример", "Пример"]):
        row.insert(1, name)
    rows[3].append("Группа товаров")
    rows[4].append("Книги")
    assert reader(read_xlsx(book(rows)), "7100") == parse(read_xlsx(sample()), "7100")
    for label in ("Количество", "ID магазина", "Дата остатков", "Название товара"):
        rows[3][-1] = label
        with pytest.raises(ReportError):
            reader(read_xlsx(book(rows)), "7100")
    assert reader(read_xlsx(book([["SKU", "Количество"], [42, 3]])), "7100") is None

from decimal import Decimal

import pytest

from tasks.native_finance.draft227 import draft
from tasks.native_finance.xlsx import read_xlsx


ROW = dict(supplier="Тест", article="001", product="0007", unit="шт.",
           qty=3, price=105, ref="Заявка 1")


def test_one_supplier_one_sheet_many_products():
    rows = [ROW.copy(), dict(ROW, article="002", product="0008", qty=2, price=1)]
    before = [row.copy() for row in rows]
    sheet, = read_xlsx(draft("Тест", rows))
    data = dict(sheet.rows)
    assert rows == before
    assert data[2][2] == "Тест"
    assert data[4][1] == "001" and data[4][2] == "0007"
    assert data[5][1] == "002" and data[5][2] == "0008"
    assert data[4][5] == Decimal("1.05")
    assert data[6][6] == Decimal("3.17")


def test_same_article_distinct_units():
    sheet, = read_xlsx(draft("Тест", [ROW, dict(ROW, unit="уп.")]))
    assert dict(sheet.rows)[5][3] == "уп."


@pytest.mark.parametrize("other", [
    ROW, dict(ROW, product="0008"), dict(ROW, article=" 001 "),
    dict(ROW, supplier="Другой", article="002"), dict(ROW, supplier=None, article="002"),
])
def test_reject_entire_mixed_or_duplicate_order(other):
    with pytest.raises(ValueError):
        draft("Тест", [ROW, other])


@pytest.mark.parametrize("rows", [
    [], [dict(ROW, product=7)], [dict(ROW, article=1)], [dict(ROW, qty=False)],
    [dict(ROW, price=1.05)], [dict(ROW, price=-1)],
])
def test_invalid_rows(rows):
    with pytest.raises(ValueError):
        draft("Тест", rows)

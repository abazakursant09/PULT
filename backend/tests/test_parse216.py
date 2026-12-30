from decimal import Decimal

import pytest

from tasks.native_finance.parse216 import cells
from tasks.native_finance.xlsx import Sheet


COLUMNS = {"first": "Alpha", "second": "Beta"}
HEADER = {2: "Beta", 5: "Alpha"}
DATA = {2: Decimal("0.00"), 5: " 001 "}


def test_sparse_reordered_header_preserves_raw_cells_and_lines():
    sheet = Sheet(((1, {1: "Title"}), (3, HEADER), (4, {}), (6, {2: None, 5: ""}),
                   (9, DATA), (12, {2: "02", 5: "001"})))
    result = cells(sheet, COLUMNS)
    assert result == [{"first": " 001 ", "second": Decimal("0.00"), "line": 9},
                      {"first": "001", "second": "02", "line": 12}]
    assert result[0]["second"] is DATA[2]


def test_exact_header_distinguishes_missing_from_empty():
    for label in ("alpha", "Alpha ", "Alpha extra", None):
        assert cells(Sheet(((1, {2: "Beta", 5: label}), (2, DATA))), COLUMNS) is None
    assert cells(Sheet(((1, HEADER),)), COLUMNS) == []


@pytest.mark.parametrize("rows", [
    ((1, {**HEADER, 6: "Beta"}),),
    ((1, HEADER), (2, DATA), (3, {1: "Alpha", 2: "Beta"})),
    ((1, HEADER), (2, DATA), (3, DATA.copy())),
    ((1, HEADER), (1, DATA)),
])
def test_duplicates_raise(rows):
    with pytest.raises(ValueError):
        cells(Sheet(rows), COLUMNS)


@pytest.mark.parametrize("bad", [
    {1: "footer"}, {2: "only"}, {5: "only"}, {2: "x", 5: " "},
    {2: None, 5: "x"}, {2: "\x00", 5: "x"}, {2: Decimal("NaN"), 5: "x"},
])
def test_bad_rows_never_return_partial_results(bad):
    with pytest.raises(ValueError):
        cells(Sheet(((1, HEADER), (2, DATA), (3, bad))), COLUMNS)


def test_ambiguous_mapping_or_reserved_line():
    for columns in ({"a": "Alpha", "b": "Alpha"}, {"line": "Alpha"}, {}):
        with pytest.raises(ValueError):
            cells(Sheet(((1, HEADER),)), columns)

import pytest

from tasks.native_finance.catalog227 import catalog
from tasks.native_finance.price226 import parse
from tasks.native_finance.xlsx import read_xlsx
from test_price226 import sample


ROW = dict(supplier="Север", article="0007", unit="шт.", minimum=1, price=1235,
           ref="Лист 1, строка 2")


def test_merge_parsed_shops_keeps_first_reference_and_tiers():
    base = ["Север", "0007", "шт.", 12.35, 1]
    bulk = [*base[:3], 10, 50]
    first = parse(read_xlsx(sample([base])))
    second = parse(read_xlsx(sample([bulk, base])))
    result = catalog(first + second)
    assert result == [ROW, dict(ROW, minimum=50, price=1000)]
    assert result[0] is not first[0]
    assert catalog(result) == result


@pytest.mark.parametrize("change", [
    dict(supplier="север"), dict(article="7"), dict(unit="шт"), dict(minimum=2),
])
def test_exact_tier_identity(change):
    other = dict(ROW, price=2222, **change)
    assert catalog([ROW, other, ROW.copy()]) == [ROW, other]


def test_conflict_invalidates_entire_catalog():
    other = dict(ROW, price=1236, ref="Лист 2, строка 7")
    assert catalog([ROW, dict(ROW, minimum=5), other]) is None
    assert catalog([other, ROW]) is None


@pytest.mark.parametrize("bad", [
    None, {}, dict(ROW, supplier=" "), dict(ROW, article=7), dict(ROW, unit=None),
    dict(ROW, ref=""), dict(ROW, minimum=True), dict(ROW, minimum=0),
    dict(ROW, price=1235.0), dict(ROW, price=False), dict(ROW, price=-1),
])
def test_malformed_rows_are_not_silently_dropped(bad):
    assert catalog([ROW, bad]) is None


def test_empty_and_absent_are_distinct():
    assert catalog([]) == []
    assert catalog(None) is None

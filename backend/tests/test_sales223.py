import pytest

from tasks.native_finance.sales223 import sales


SALE = dict(kind="sale", order="001", sku="A", qty=3, id="s1")
RETURN = dict(kind="return", order="001", sku="A", qty=1, id="r1")


def test_unsorted_partial_returns_and_exact_repeats():
    rows = [RETURN, dict(SALE, order="1", id="s2", qty=5), SALE,
            dict(RETURN, id="r2", qty=2), SALE.copy(), RETURN.copy()]
    result = sales(rows)
    assert result == sales(rows[::-1])
    assert set(result) == {"sold", "returned", "note"}
    assert (result["sold"], result["returned"]) == (8, 3)
    assert result["note"]


def test_no_returns_in_rows():
    result = sales([SALE, SALE.copy()])
    assert (result["sold"], result["returned"]) == (3, 0)


@pytest.mark.parametrize("rows", [
    None, [], [None], [SALE, None], [RETURN], [SALE, {}],
    [SALE, dict(RETURN, order="1")], [SALE, dict(RETURN, sku="B")],
    [SALE, dict(SALE, id="s2", order="2", sku="B")],
    [SALE, dict(SALE, id="s2")], [SALE, dict(SALE, qty=4)],
    [SALE, dict(RETURN, id="s1")], [SALE, RETURN, dict(RETURN, qty=2)],
    [SALE, dict(SALE, order="2", id="s2"), RETURN, dict(RETURN, id="r2", qty=3)],
])
def test_unresolved_or_ambiguous_rows_invalidate_both_totals(rows):
    result = sales(rows)
    assert result["sold"] is result["returned"] is None
    assert result["note"]


@pytest.mark.parametrize("change", [
    dict(qty=True), dict(qty=1.0), dict(qty=0), dict(qty=-1), dict(qty=None),
    dict(id=""), dict(id=" r1"), dict(id=1), dict(sku=None), dict(order=" "),
    dict(kind="refund"),
])
def test_invalid_return_is_not_skipped(change):
    result = sales([SALE, dict(RETURN, **change)])
    assert result["sold"] is result["returned"] is None

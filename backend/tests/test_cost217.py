import pytest

from tasks.native_finance.cost217 import cost


ROW = dict(sku="001", batch="007", status="short", qty=10, packed=8, received=6, delta=-4)


@pytest.mark.parametrize("status,packed,received,missing", [
    ("short", 8, 6, 2),
    ("short", 8, 0, 8),
    ("short", 0, 0, 0),
    ("short", 5, 6, 0),
    ("complete", 12, 10, 2),
    ("over", 13, 11, 2),
    ("over", 10, 11, 0),
])
def test_packed_not_plan(status, packed, received, missing):
    row = dict(ROW, status=status, packed=packed, received=received, delta=received - ROW["qty"])
    result = cost(row, 123)
    assert result["missing"] == missing
    assert result["value"] == missing * 123
    assert result["reason"]


def test_unconfirmed_counts_or_nonfinal_status():
    rows = [None, {}, dict(ROW, status="conflict"), dict(ROW, status="missing"),
            dict(ROW, status="partial")]
    for key in ("packed", "received"):
        rows.append({k: v for k, v in ROW.items() if k != key})
        rows.extend(dict(ROW, **{key: n}) for n in (None, False, True, -1, 2.0, "2"))
    for row in rows:
        result = cost(row, 123)
        assert result["missing"] is result["value"] is None
        assert result["reason"]


def test_unknown_cost_keeps_count_without_inventing_value():
    assert cost(ROW)["value"] is None
    for price in (None, 0, -1, True, False, 1.0, "123"):
        result = cost(ROW, price)
        assert result["missing"] == 2 and result["value"] is None
        assert result["reason"]
        assert cost(dict(ROW, packed=6), price)["value"] is None

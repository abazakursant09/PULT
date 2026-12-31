import pytest

from tasks.native_finance.discount225 import discount


@pytest.mark.parametrize("price,cap,qty,unit,total,bps", [
    (300, 200, 4, 100, 400, 3334),
    (800, 700, 3, 100, 300, 1250),
    (100, 100, 2, 0, 0, 0),
    (100, 120, 2, 0, 0, 0),
    (100, 0, 2, 100, 200, 10000),
    (10**25, 10**25 - 1, 7, 1, 7, 1),
    (10**25, 5 * 10**24 - 1, 1, 5 * 10**24 + 1, 5 * 10**24 + 1, 5001),
])
def test_exact_amounts_and_ceiling_bps(price, cap, qty, unit, total, bps):
    result = discount(price, cap, qty)
    assert result == dict(unit=unit, total=total, bps=bps)
    assert all(type(value) is int for value in result.values())


@pytest.mark.parametrize("index", range(3))
@pytest.mark.parametrize("invalid", [None, True, -1, 1.0, "1"])
def test_invalid_values(index, invalid):
    args = [100, 90, 2]
    args[index] = invalid
    assert discount(*args) == dict(unit=None, total=None, bps=None)


@pytest.mark.parametrize("price,qty", [(0, 1), (100, 0)])
def test_positive_price_and_quantity_required(price, qty):
    assert discount(price, 90, qty) == dict(unit=None, total=None, bps=None)

import pytest

from tasks.native_finance.express211 import express


@pytest.mark.parametrize("units,fast_units,qty,gain,fee,saved,net,worth", [
    (10, 4, 20, 101, 605, 6, 1, True),
    (10, 4, 3, 101, 303, 3, 0, False),
    (10, 4, 3, 101, 304, 3, -1, False),
    (8, 8, 4, 500, 25, 0, -25, False),
    (0, 0, 1, 100, 0, 0, 0, False),
    (4, 0, 4, 0, 10, 4, -10, False),
    (4, 0, 4, 100, 0, 4, 400, True),
])
def test_incremental_benefit(units, fast_units, qty, gain, fee, saved, net, worth):
    result = express(units, fast_units, qty, gain, fee)
    assert result == {"saved": saved, "net": net, "worth": worth}
    assert result["worth"] is worth


@pytest.mark.parametrize("index", range(5))
@pytest.mark.parametrize("invalid", [True, False, None, -1, 1.0, "1"])
def test_strict_nonnegative_integers(index, invalid):
    args = [10, 2, 5, 100, 20]
    args[index] = invalid
    assert express(*args) is None


def test_invalid_shipment():
    assert express(2, 3, 1, 100, 25) is None
    assert express(2, 1, 0, 100, 25) is None

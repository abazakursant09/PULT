from tasks.native_finance.landed225 import landed


UNKNOWN = dict(total=None, good=None, unit=None)


def test_defects_reduce_yield_without_charging_twice():
    assert landed(100, 5, 2, 20, 10, 0) == dict(total=530, good=3, unit=177)
    assert landed(100, 5, 2, 20, 10, 200) == dict(total=330, good=3, unit=110)
    assert landed(100, 5, 2, 20, 10, 201) == UNKNOWN
    assert landed(100, 5, 0, 20, 10, 1) == UNKNOWN


def test_no_good_units_keeps_known_lot_cost():
    assert landed(100, 2, 2, 5, 3, 200) == dict(total=8, good=0, unit=None)
    assert landed(100, 2, 2, 0, 0, 200) == dict(total=0, good=0, unit=None)


def test_ceiling_uses_exact_integer_arithmetic():
    price = 2**53 + 1
    assert landed(price, 3, 0, 1, 0, 0) == dict(total=price * 3 + 1, good=3, unit=price + 1)
    assert landed(100, 3, 0, 0, 0, 0) == dict(total=300, good=3, unit=100)


def test_invalid_or_missing_inputs():
    assert landed(100, 0, 0, 0, 0, 0) == UNKNOWN
    assert landed(100, 2, 3, 0, 0, 0) == UNKNOWN
    for i in range(6):
        for invalid in (None, -1, True, False, 1.0, "1"):
            args = [100, 5, 1, 20, 10, 5]
            args[i] = invalid
            assert landed(*args) == UNKNOWN

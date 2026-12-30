from tasks.native_finance.change226 import change


def test_signed_change_from_original_price():
    assert change(800, 900) == dict(delta=100, bps=1250)
    assert change(900, 800) == dict(delta=-100, bps=-1111)
    assert change(100, 100) == dict(delta=0, bps=0)
    assert change(100, 0) == dict(delta=-100, bps=-10000)


def test_symmetric_rounding_without_float_conversion():
    for sign in (-1, 1):
        for delta, bps in ((1, 0), (2, 1), (3, 1), (6, 2)):
            assert change(40000, 40000 + sign * delta) == dict(delta=sign * delta, bps=sign * bps)
    assert change(10**20, 10**20 + 1) == dict(delta=1, bps=0)


def test_invalid_prices_and_zero_base():
    invalid = dict(delta=None, bps=None)
    assert change(0, 100) == invalid
    for value in (None, True, False, -1, 1.0, "100"):
        assert change(value, 100) == invalid
        assert change(100, value) == invalid

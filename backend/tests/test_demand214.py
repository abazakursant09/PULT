from tasks.native_finance.demand214 import demand


def test_growth_decline_and_zero_sales():
    assert demand(10, 12, 4, 6) == dict(expected=15, residual=-3, trend=5)
    assert demand(10, 8, 4, 2) == dict(expected=5, residual=3, trend=-5)
    assert demand(10, 0, 4, 0) == dict(expected=0, residual=0, trend=-10)


def test_round_half_up_before_computing_differences():
    assert demand(5, 2, 2, 1) == dict(expected=3, residual=-1, trend=-2)
    assert demand(7, 2, 3, 1) == dict(expected=2, residual=0, trend=-5)
    assert demand(8, 2, 3, 1) == dict(expected=3, residual=-1, trend=-5)
    large = 2**54 + 1
    assert demand(large, large, 3, 3) == dict(expected=large, residual=0, trend=0)


def test_invalid_units_and_zero_baselines():
    for index in range(4):
        for value in (None, True, False, 1.0, "1", -1):
            units = [1, 1, 1, 1]
            units[index] = value
            assert demand(*units) is None
    assert demand(0, 1, 1, 1) is None
    assert demand(1, 1, 0, 1) is None

from tasks.native_finance.point224 import point


def test_percentage_point_at_observed_volume():
    assert point(200, 4, 1001) == 500
    assert point(250, 3, 5) == 4
    assert point(1000, 1, 123) == 1230
    assert point(7, 7, 99) == 0
    assert point(10, 1, 0) == 0


def test_undefined_rate_or_invalid_counts():
    for args in ((0, 0, 0), (20, 0, 0), (20, -1, 5), (2, 3, 5), (2, 1, -1)):
        assert point(*args) is None


def test_only_integer_inputs():
    for value in (None, True, False, 1.0, "1"):
        assert point(value, 1, 1) is None
        assert point(1, value, 1) is None
        assert point(1, 1, value) is None

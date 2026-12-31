from tasks.native_finance.limit208 import limit


def test_uncovered_units_only():
    assert limit(10, 3, 2, 12501, 1) == 5
    assert limit(10, 0, 0, 1, 1) == 10
    assert limit(10, 3, 7, 100, 5) == 0
    assert limit(10, 11, 2, 100, 5) == 0
    assert limit(0, 0, 0, 100, 5) == 0


def test_no_purchase_without_positive_gain():
    assert limit(10, 1, 2, 500, -1) == 0
    assert limit(10, 1, 2, 500, 0) == 0


def test_unreliable_inputs_take_precedence():
    for i in range(5):
        for invalid in (None, True, 1.0, '1'):
            args = [10, 10, 0, 500, -1]
            args[i] = invalid
            assert limit(*args) is None
    for i in range(4):
        args = [10, 1, 2, 500, 1]
        args[i] = -1
        assert limit(*args) is None
    assert limit(10, 1, 2, 0, 1) is None

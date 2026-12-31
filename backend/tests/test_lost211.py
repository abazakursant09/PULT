from tasks.native_finance.lost211 import lost


def test_positive_profit_only():
    assert lost(3, 12501) == 37503
    assert lost(0, 12501) == 0
    assert lost(7, 0) == 0
    assert lost(7, -100) == 0


def test_unknown_or_invalid_even_with_zero():
    for bad in (None, True, False, 1.0, '1'):
        assert lost(bad, 0) is None
        assert lost(0, bad) is None
    assert lost(-1, 100) is None


def test_safe_js_inputs_and_product():
    maximum = 2**53 - 1
    assert lost(1, maximum) == maximum
    assert lost(maximum, 1) == maximum
    assert lost(1, -maximum) == 0
    assert lost(maximum + 1, 0) is None
    assert lost(0, maximum + 1) is None
    assert lost(1, -maximum - 1) is None
    assert lost(2, 2**52) is None
    assert lost(2, 2**52 - 1) == maximum - 1

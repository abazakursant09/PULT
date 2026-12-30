from tasks.native_finance.protect212 import protect


def test_safe_surplus():
    assert protect(20, 8, 3, 5) == 4
    assert protect(20, 0, 0, 0) == 20


def test_exact_coverage_and_shortfall():
    assert protect(16, 8, 3, 5) == 0
    assert protect(15, 8, 3, 5) == 0
    assert protect(0, 0, 0, 0) == 0


def test_all_inputs_require_nonnegative_integers():
    for index in range(4):
        for invalid in (None, -1, True, False, 1.0, '1'):
            args = [0, 0, 0, 0]
            args[index] = invalid
            assert protect(*args) is None

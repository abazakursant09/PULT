from tasks.native_finance.ceiling225 import ceiling


def test_lot_costs_once_and_no_reimbursement_for_defects():
    price = ceiling(1000, 200, 10, 2, 101, 50)
    assert price == 624
    assert 1000 * 8 - price * 10 - 151 >= 200 * 8
    assert 1000 * 8 - (price + 1) * 10 - 151 < 200 * 8


def test_zero_ceiling_is_distinct_from_impossible_target():
    assert ceiling(100, 0, 3, 0, 0, 0) == 100
    assert ceiling(100, 100, 3, 0, 0, 0) == 0
    assert ceiling(100, 99, 3, 2, 0, 0) == 0
    assert ceiling(100, 99, 3, 2, 1, 0) == 0
    assert ceiling(100, 99, 3, 2, 1, 1) is None
    assert ceiling(100, 101, 3, 0, 0, 0) is None


def test_requires_at_least_one_good_unit():
    for qty, defects in ((0, 0), (4, 4), (4, 5)):
        assert ceiling(100, 10, qty, defects, 0, 0) is None


def test_all_inputs_require_explicit_nonnegative_integers():
    for index in range(6):
        for value in (None, -1, True, False, 1.0, "1"):
            args = [1000, 100, 5, 1, 10, 20]
            args[index] = value
            assert ceiling(*args) is None

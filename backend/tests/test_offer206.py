from tasks.native_finance.offer206 import offer


def test_best_verified_price_and_rounding_tie():
    # 101 and 100 both retain 50 after rounding commission per unit.
    for prices in ([98, 101, 100, 98], [100, 98, 101]):
        assert offer(3, 106, 20, 5000, 5, 10, prices) == dict(
            price=101, now=75, later=74, delta=1)


def test_no_loss_and_strict_improvement():
    assert offer(3, 106, 20, 5000, 5, 9, [101]) is None
    assert offer(2, 100, 90, 0, 0, 30, [89]) is None
    assert offer(2, 100, 90, 0, 0, 30, [90]) == dict(
        price=90, now=0, later=-10, delta=10)


def test_no_invented_price_or_missing_inputs():
    for prices in (None, [], [0, -1, True, 99.9, 100, 101]):
        assert offer(1, 100, 0, 0, 0, 100, prices) is None
    args = [1, 100, 20, 1000, 0, 100, [90]]
    for i, bad in enumerate((0, 0, None, 10000, False, -1)):
        values = args.copy()
        values[i] = bad
        assert offer(*values) is None

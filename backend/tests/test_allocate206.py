from unittest.mock import patch

from tasks.native_finance.allocate206 import allocate


def option(sku="A", cost=600, gain=700, limit=1, confirmed=True):
    return dict(sku=sku, cost=cost, gain=gain, limit=limit, confirmed=confirmed)


def test_combination_beats_ratio_and_is_repeatable():
    a, b = option(), option("B", 500, 550, 2)
    best = dict(orders={"B": 2}, spent=1000, gain=1100)
    assert allocate(1000, [a, b]) == allocate(1000, [b, a, dict(b)]) == best
    assert allocate(3000, [b, b]) == best


def test_cheaper_tie_and_no_speculative_orders():
    rows = [option(), option("B", 550), option("C", 1, 2000, confirmed=False),
            option("D", gain=-1), option("E", limit=0), option("F", gain=0)]
    assert allocate(600, rows) == dict(orders={"B": 1}, spent=550, gain=700)
    empty = dict(orders={}, spent=0, gain=0)
    assert allocate(0, rows) == allocate(549, rows) == allocate(100, []) == empty


def test_ambiguous_or_invalid_input():
    for value in (True, -1, 1.5, None, 2**53):
        assert allocate(value, [option()]) is None
    for row in (option(" "), option(cost=False), option(cost=0), option(gain=True),
                option(limit=-1), option(confirmed=1), option(limit=2**53)):
        assert allocate(1000, [row]) is None
    assert allocate(1000, [option(), option(" A ", limit=2)]) is None
    assert allocate(1000, [option(), option(confirmed=False)]) is None


def test_limits_never_return_partial_orders():
    with patch("tasks.native_finance.allocate206._plan", return_value=None) as plan:
        assert allocate(600, [option()] * 1001) is None
        assert allocate(600, [option("a" * 257)]) is None
        plan.assert_not_called()
        assert allocate(600, [option(limit=10**9)]) is None
        plan.assert_called_once_with([("A", 600, 700, 1)], 600)
    assert allocate(2, [option(cost=1, gain=2**52, limit=2)]) is None

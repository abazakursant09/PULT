from itertools import product

import pytest

from tasks.native_finance.split225 import split


def offer(name, good, total, available=1):
    return dict(supplier=name, good=good, total=total, available=available)


def test_overage_counts_against_original_demand():
    offers = [offer("A", 7, 1), offer("B", 6, 50), offer("C", 5, 40)]
    plan = split(offers, 10, 90, 6000)
    assert plan["lots"] == {"B": 1, "C": 1}
    assert plan["cost"] == 90
    assert split(offers, 10, 89, 6000)["cost"] is None
    assert split(offers, 10, 90, 5999)["cost"] is None


def test_whole_lot_optimum_matches_exhaustive_search():
    offers = [offer("A", 2, 5, 6), offer("B", 3, 7, 4), offer("C", 5, 13, 2)]
    for demand, bps, budget in product(range(1, 29), (4000, 7000, 10000), (25, 100)):
        cap = demand * bps // 10000
        expected = min((5*a + 7*b + 13*c
                        for a, b, c in product(range(7), range(5), range(3))
                        if max(2*a, 3*b, 5*c) <= cap and 2*a + 3*b + 5*c >= demand
                        and 5*a + 7*b + 13*c <= budget), default=None)
        plan = split(offers, demand, budget, bps)
        assert plan["cost"] == expected
        lots = plan["lots"]
        if expected is None:
            assert lots == {}
            continue
        assert sum(o["total"] * lots.get(o["supplier"], 0) for o in offers) == expected
        units = []
        for o in offers:
            qty = lots.get(o["supplier"], 0)
            assert 0 <= qty <= o["available"]
            units.append(qty * o["good"])
        assert sum(units) >= demand and max(units) <= cap


def test_ties_do_not_depend_on_input_order():
    offers = [offer("B", 1, 0), offer("A", 1, 0)]
    assert split(offers, 1, 0, 10000) == split(offers[::-1], 1, 0, 10000)
    assert split(offers, 1, 0, 10000)["lots"] == {"A": 1}


@pytest.mark.parametrize("offers", [
    None, [], [None], [offer("A", 1, None)], [offer("A", 0, 1)],
    [offer("A", 1, -1)], [offer("A", 1, 1, True)], [offer(" ", 1, 1)],
    [offer("A", 1, 1), offer("A", 1, 1)],
])
def test_unusable_offers(offers):
    result = split(offers, 1, 10, 10000)
    assert result["lots"] == {} and result["cost"] is None and result["note"]


def test_limits_and_missing_inputs():
    offers = [offer("A", 1, 1, 10**9)]
    for args in [(None, 1, 10000), (1, None, 10000), (1, 1, None),
                 (True, 1, 10000), (1, 1, 10001), (10**9, 10**9, 10000)]:
        assert split(offers, *args)["cost"] is None

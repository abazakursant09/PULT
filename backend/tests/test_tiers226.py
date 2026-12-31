import pytest

from tasks.native_finance.tiers226 import optimize


def offer(name, qty=1, price=10, **kwargs):
    return dict(dict(supplier=name, qty=qty, defects=0, available=10,
                     freight=0, packing=0, tiers=[dict(minimum=1, price=price)]), **kwargs)


def test_all_units_tier_on_purchased_units_and_per_lot_charges():
    a = offer("A", 5, defects=1, freight=2, packing=3,
              tiers=[dict(minimum=10, price=7), dict(minimum=1, price=20)])
    result = optimize([a], 8, 80, 10000, 12, 2)
    assert result["lots"] == {"A": 2}
    assert result["prices"] == {"A": 7}
    assert result["cost"] == 80
    assert optimize([a], 8, 79, 10000, 12, 2)["cost"] is None


def test_lower_price_can_make_extra_lot_cheaper():
    a = offer("A", 3, tiers=[dict(minimum=1, price=10), dict(minimum=6, price=3)])
    b = offer("B", 4, price=5)
    result = optimize([a, b], 7, 100, 9000, 12, 2)
    assert result["lots"] == {"A": 2, "B": 1}
    assert result["cost"] == 38
    assert optimize([a, b], 7, 100, 8500, 12, 2)["cost"] == 50


def test_no_surplus_revenue_or_cross_supplier_subsidy():
    pair = [offer("A", 3), offer("B", 3)]
    assert optimize(pair, 5, 100, 6000, 14, 2)["cost"] == 60
    assert optimize(pair, 5, 100, 6000, 13, 2)["cost"] is None
    assert optimize(pair, 5, 100, 5999, 20, 2)["cost"] is None
    pair = [offer("A", 2, 1), offer("B", 2, 11)]
    assert optimize(pair, 4, 100, 5000, 12, 2)["cost"] is None


def test_ties_are_independent_of_input_order():
    rows = [offer("B"), offer("A")]
    result = optimize(rows, 1, 10, 10000, 10, 0)
    assert result == optimize(rows[::-1], 1, 10, 10000, 10, 0)
    assert result["lots"] == {"A": 1}


@pytest.mark.parametrize("rows", [
    [offer("A"), offer("A")], [offer("A", defects=1)], [offer("A", available=1)],
    [offer("A", packing=True)], [offer("A", price=-1)], [offer("A", tiers=[])],
    [offer("A", tiers=[dict(minimum=3, price=1)])],
    [offer("A", tiers=[dict(minimum=1, price=1), dict(minimum=1, price=2)])],
])
def test_invalid_or_infeasible_has_no_partial_plan(rows):
    result = optimize(rows, 2, 100, 10000, 20, 0)
    assert result["cost"] is None and result["note"]
    assert result["lots"] == result["prices"] == {}


def test_work_limit_never_returns_unproven_optimum():
    rows = [offer(s, available=2000) for s in "AB"]
    assert optimize(rows, 2000, 20000, 10000, 10, 0)["cost"] is None

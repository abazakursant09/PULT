import pytest

from tasks.native_finance.freight227 import freight


TERMS = dict(minimum=100, freight=25, free=200)


@pytest.mark.parametrize("goods,charge,gap", [
    (99, None, 101),
    (100, 25, 100),
    (199, 25, 1),
    (200, 0, 0),
    (201, 0, 0),
])
def test_order_boundaries_without_adding_goods(goods, charge, gap):
    result = freight(goods, TERMS)
    assert (result["charge"], result["gap"]) == (charge, gap)
    assert result["note"]


def test_minimum_applies_even_when_free_threshold_is_met():
    assert freight(99, dict(TERMS, free=50))["charge"] is None
    assert freight(100, dict(TERMS, free=0))["charge"] == 0


def test_no_free_threshold_charges_once():
    result = freight(10**25, dict(TERMS, free=None))
    assert result["charge"] == 25 and result["gap"] is None


@pytest.mark.parametrize("field", ["goods", "minimum", "freight", "free"])
@pytest.mark.parametrize("bad", [-1, True, 1.0, "1"])
def test_invalid_kopecks(field, bad):
    values = dict(TERMS, goods=150)
    values[field] = bad
    result = freight(values.pop("goods"), values)
    assert result["charge"] is result["gap"] is None


@pytest.mark.parametrize("terms", [None, {}, {"minimum": 0, "freight": 25}])
def test_missing_terms_are_not_assumed(terms):
    result = freight(150, terms)
    assert result["charge"] is result["gap"] is None

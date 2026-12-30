from decimal import Decimal, ROUND_HALF_UP

import pytest

from tasks.native_finance.discount205 import assess


def sample(**changes):
    return dict(dict(sku="A", market="ozon", extra=3, price=100, offer=99,
                     cost=60, variable=10, storage=6, fee_bps=0), **changes)


def test_tie_is_not_enough_storage_is_per_lot():
    result = assess(sample())
    assert (result["floor"], result["discount"]) == (99, 1)
    assert "выгоднее на 0,03 ₽" in result["line"]
    assert "не выгоднее" in assess(sample(offer=98))["line"]


def test_nonnegative_profit_and_no_discount():
    assert assess(sample(storage=91, offer=70))["floor"] == 70
    assert "убыточна" in assess(sample(storage=100, offer=69))["line"]
    assert assess(sample(storage=1))["discount"] == 0
    impossible = assess(sample(storage=0))
    assert impossible["floor"] == 101 and impossible["discount"] is None
    assert assess(sample(cost=0, variable=0, storage=301))["floor"] == 0


@pytest.mark.parametrize("rate", [0, 1, 1250, 3333, 5000, 9999])
@pytest.mark.parametrize("storage", [0, 1, 6, 1000])
def test_exact_minimum_with_per_unit_rounding(rate, storage):
    def lot(p):
        fee = (Decimal(p * rate) / 10000).quantize(Decimal(1), rounding=ROUND_HALF_UP)
        return (p - fee - 70) * 3

    result = assess(sample(fee_bps=rate, storage=storage))
    floor = result["floor"]
    later = lot(100) - storage
    assert lot(floor) >= 0 and lot(floor) > later
    assert lot(floor - 1) < 0 or lot(floor - 1) <= later
    assert result["discount"] == (100 - floor if floor <= 100 else None)


def test_half_kopeck_rounded_per_unit_not_per_lot():
    result = assess(sample(price=100, offer=99, cost=0, variable=0, fee_bps=5000, storage=3))
    assert result["floor"] == 100
    assert "не выгоднее" in result["line"]


@pytest.mark.parametrize("change", [
    {"extra": 0}, {"extra": True}, {"cost": None}, {"variable": -1},
    {"storage": None}, {"price": 0.1}, {"fee_bps": 10000}, {"fee_bps": -1},
])
def test_incomplete_or_invalid(change):
    result = assess(sample(**change))
    assert result["floor"] is result["discount"] is None
    assert "Уточните" in result["line"]


def test_offer_optional_for_floor_only():
    result = assess(sample(offer=None))
    assert result["floor"] == 99 and "Укажите цену" in result["line"]

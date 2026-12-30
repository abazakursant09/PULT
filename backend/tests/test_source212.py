import pytest

from tasks.native_finance.source212 import source


RISK = dict(asof="2024-02-28", first="2024-03-01", units=3, gain=150)
ROUTE = dict(donor="shop-2", label="Склад Б", fee=31, eta="2024-03-01",
             donorGain=40, confirmed=True, asof="2024-02-28")


def test_arrival_on_first_or_before_and_only_external_surplus():
    assert source(RISK, dict(ROUTE, extra=99), 2) == dict(
        kind="move", donor="shop-2", label="Склад Б", fee=31, eta="2024-03-01",
        qty=2, donor_loss=80, net=189)
    early = source(RISK, dict(ROUTE, eta="2024-02-29"), 8)
    assert (early["qty"], early["donor_loss"], early["net"]) == (3, 120, 299)


@pytest.mark.parametrize("changes", [
    {"eta": "2024-02-28"}, {"eta": "2024-02-27"}, {"eta": "2024-03-02"},
    {"eta": "2024-02-30"}, {"eta": "20240301"}, {"asof": "2024-02-27"},
    {"confirmed": 1}, {"confirmed": False}, {"label": " "}, {"donor": None},
    {"donorGain": None}, {"fee": -1},
])
def test_route_rejected(changes):
    assert source(RISK, dict(ROUTE, **changes), 2) is None


def test_missing_risk_or_no_surplus():
    for risk in (None, {"reason": "hold"}, dict(RISK, first=None), dict(RISK, units=0)):
        assert source(risk, ROUTE, 2) is None
    for extra in (None, True, 0, -1):
        assert source(RISK, ROUTE, extra) is None


def test_signed_effect_not_a_shipment_decision():
    assert source(RISK, dict(ROUTE, fee=220), 2)["net"] == 0
    assert source(RISK, dict(ROUTE, fee=221), 2)["net"] == -1

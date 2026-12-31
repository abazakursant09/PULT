import pytest

from tasks.native_finance.funnel200 import calculate_funnel, compare_skus


def sample(counts=(100, 90, 60, 30, 25), **changes):
    scope = dict(market="wb", store="demo", sku="A", cohort="week-1",
                 start="2026-01-01", end="2026-01-07", unit="unique_users",
                 confirmed=True)
    scope.update(changes)
    return [dict(scope, stage=key, count=value) for key, value in zip(
        ("impressions", "clicks", "cart", "orders", "buyouts"), counts)]


@pytest.mark.parametrize("market", ["wb", "ozon", "ym"])
def test_steps_and_first_largest_drop(market):
    result = calculate_funnel(reversed(sample(market=market)))
    assert result["status"] == "OK"
    assert [s["conversion_pct"] for s in result["steps"]] == [
        "90.00", "66.67", "50.00", "83.33"]
    assert [s["lost"] for s in result["steps"]] == [10, 30, 30, 5]
    assert result["priority"]["target"] == "cart"
    assert result["priority"]["check"]


@pytest.mark.parametrize("change", [{"count": None}, {"confirmed": False}, {"confirmed": 1}])
def test_hold(change):
    rows = sample()
    rows[2].update(change)
    result = calculate_funnel(rows)
    assert result["missing"] == ["cart"]
    assert result["counts"]["cart"] is None
    assert result["status"] == "HOLD"
    assert not result["steps"] and result["priority"] is None
    assert calculate_funnel([])["status"] == "HOLD"


def test_zero_is_not_missing():
    result = calculate_funnel(sample((1, 0, 0, 0, 0)))
    assert [s["conversion_pct"] for s in result["steps"]] == ["0.00", None, None, None]
    assert calculate_funnel(sample((1, 1, 1, 1, 1)))["priority"] is None
    assert calculate_funnel(sample((32, 1, 1, 1, 1)))["steps"][0]["conversion_pct"] == "3.13"


@pytest.mark.parametrize("change", [
    {"market": "ym"}, {"store": "other"}, {"sku": "B"}, {"cohort": "other"},
    {"start": "2026-01-02"}, {"end": "2026-01-08"}, {"unit": "unique_sessions"},
    {"unit": "events"}, {"count": True}, {"count": -1}, {"count": 90.0},
    {"count": 101}, {"stage": "cart"}, {"stage": "unknown"}, {"cohort": ""},
])
def test_reject_inconsistent_observation(change):
    rows = sample()
    rows[1].update(change)
    with pytest.raises(ValueError):
        calculate_funnel(rows)


def test_comparison():
    a, b = sample(), sample((100, 75, 50, 40, 35), sku="B")
    result = compare_skus([a, b])
    assert result["status"] == "OK"
    assert result["by_sku"]["B"]["steps"][0]["conversion_pct"] == "75.00"
    assert compare_skus([a, b[:-1]])["status"] == "HOLD"
    for other in (a, sample(sku="B", store="other"), sample(sku="B", end="2026-01-08"),
                  sample(sku="B", unit="unique_sessions"), sample(sku="B", cohort="other")):
        with pytest.raises(ValueError):
            compare_skus([a, other])

import pytest

from tasks.native_finance.totals214 import totals


def ok(**changes):
    return dict(dict(sku="A", batch="1", status="ok", net=80,
                     forecast=100, variance=-20), **changes)


def test_unique_pairs_and_signed_totals():
    rows = [ok(), ok(), ok(sku="B", net=-160, variance=-260), ok(batch="2"),
            ok(batch="3", status="hold")]
    expected = dict(net=0, forecast=300, variance=-300, count=3, pending=1)
    assert totals(rows) == totals(rows[::-1]) == expected


def test_no_confirmed_amounts():
    empty = dict(net=None, forecast=None, variance=None, count=0, pending=0)
    assert totals([]) == empty
    hold = dict(sku="A", batch="1", status="hold", forecast=100)
    pending = dict(hold, batch="2", status="pending")
    assert totals([hold, pending, hold.copy()]) == dict(empty, pending=2)


@pytest.mark.parametrize("other", [
    ok(net=81, variance=-19), ok(status="hold"), ok(forecast=90, variance=-10),
])
def test_conflicting_pair(other):
    with pytest.raises(ValueError):
        totals([ok(), other])


@pytest.mark.parametrize("bad", [
    None, {}, ok(sku=""), ok(batch=" 1"), ok(status="pending", sku=1),
    ok(net=None), ok(net=80.0), ok(forecast=True, variance=79),
    ok(forecast=0, variance=80), ok(variance=False), ok(variance=20),
])
def test_invalid_history(bad):
    with pytest.raises(ValueError):
        totals([bad])

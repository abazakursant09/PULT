import pytest

from tasks.native_finance.offset217 import offset


def event(key, kind, amount, **extra):
    return dict(id=key, kind=kind, amount=amount, ref="doc-" + key, **extra)


PAY = event("p", "payment", 250)
RETURN = event("r", "return", 2)
UNDO = event("u", "reversal", 50, parent="p")


def test_order_and_exact_replays_do_not_change_totals():
    events = [UNDO, RETURN, PAY]
    result = offset(5, 100, events * 2)
    assert result == offset(5, 100, events[::-1])
    assert result["status"] == "ok"
    assert (result["restored"], result["paid"], result["outstanding"]) == (2, 200, 100)


def test_missing_cost_preserves_verified_totals():
    result = offset(5, None, [PAY, RETURN, UNDO])
    assert result["status"] == "hold" and result["outstanding"] is None
    assert (result["restored"], result["paid"]) == (2, 200)
    assert "себестоимость" in result["reason"]


def test_payment_checked_after_returns_and_reversals():
    result = offset(4, 100, [PAY, RETURN])
    assert result["status"] == "hold" and result["outstanding"] is None
    assert "превышает" in result["reason"]
    covered = offset(4, 100, [PAY, RETURN, UNDO])
    assert covered["status"] == "ok" and covered["outstanding"] == 0
    assert offset(4, 100, [])["outstanding"] == 400


@pytest.mark.parametrize("events", [
    [PAY, dict(PAY, amount=100)], [PAY, dict(PAY, ref="other")],
    [RETURN, dict(RETURN, id="r2"), dict(RETURN, id="r3")],
    [UNDO], [RETURN, dict(UNDO, parent="r")], [PAY, dict(UNDO, parent="")],
    [PAY, event("q", "payment", 100), UNDO, dict(UNDO, id="u2", amount=201)],
    [dict(PAY, amount=True)], [dict(PAY, amount=0)], [dict(PAY, amount=1.5)],
    [dict(PAY, id=" ")], [dict(PAY, ref=None)], [dict(PAY, kind="other")],
])
def test_unreliable_events_hold(events):
    result = offset(5, 100, events)
    assert result["status"] == "hold" and result["reason"]
    assert result["outstanding"] is None


@pytest.mark.parametrize("missing,cost", [(-1, 100), (True, 100), (2, False), (2, -1)])
def test_invalid_inputs(missing, cost):
    assert offset(missing, cost, [])["status"] == "hold"

import pytest

from tasks.native_finance.check219 import check


STOCK = dict(id="s", kind="restock", amount=2, ref="stock")
PAY = dict(id="p", kind="payment", amount=250, ref="payment")
REV = dict(id="r", kind="reversal", amount=50, ref="reverse", parent="p")


@pytest.mark.parametrize("qty,cost,events,status,missing,paid,outstanding", [
    (5, 100, [], "open", 5, 0, 500),
    (5, 100, [REV, STOCK, PAY], "open", 3, 200, 100),
    (4, 100, [PAY, STOCK, REV], "closed", 2, 200, 0),
    (4, 100, [PAY, STOCK], "hold", 2, 250, None),
    (5, None, [STOCK, REV, PAY], "hold", 3, 200, None),
    (None, 100, [PAY], "hold", None, 250, None),
    (2, None, [STOCK], "closed", 0, 0, 0),
    (2, None, [STOCK, PAY], "hold", 0, 250, None),
    (2, None, [STOCK, PAY, dict(REV, amount=250)], "closed", 0, 0, 0),
])
def test_balances_and_exact_replays(qty, cost, events, status, missing, paid, outstanding):
    result = check(qty, cost, events)
    assert result == check(qty, cost, events[::-1] + [dict(e) for e in events])
    assert result["reason"]
    assert (result["status"], result["missing"], result["paid"], result["outstanding"]) == (
        status, missing, paid, outstanding)


@pytest.mark.parametrize("events", [
    None, [None], [STOCK, dict(STOCK, ref="other")], [STOCK, dict(PAY, id="s")],
    [dict(STOCK, amount=6)], [dict(STOCK, kind="return")], [dict(STOCK, amount=True)],
    [dict(PAY, amount=0)], [dict(PAY, ref="")], [dict(PAY, id=" ")],
    [REV], [STOCK, dict(REV, parent="s")], [PAY, dict(REV, parent=None)],
    [PAY, REV, dict(REV, id="r2", amount=201)],
])
def test_unreliable_events_hold(events):
    result = check(5, 100, events)
    assert result["status"] == "hold" and result["outstanding"] is None


@pytest.mark.parametrize("qty,cost", [(0, 100), (True, 100), (2, 0), (2, -1), (2, 1.0)])
def test_invalid_inputs(qty, cost):
    assert check(qty, cost, [STOCK])["status"] == "hold"

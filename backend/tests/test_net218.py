import pytest

from tasks.native_finance.net218 import net


LOSS = dict(id="l", kind="loss", amount=100, parent=None)
PAY = dict(id="p", kind="payment", amount=100, parent=None)
REV = dict(id="r", kind="reversal", amount=30, parent="p")


@pytest.mark.parametrize("events, paid, status", [
    ([], 0, "open"),
    ([PAY], 100, "closed"),
    ([REV, PAY], 70, "open"),
    ([REV, dict(REV, id="r2", amount=70), PAY], 0, "open"),
    ([REV, PAY, dict(PAY, id="p2", amount=30)], 100, "closed"),
])
def test_order_and_replays(events, paid, status):
    rows = [LOSS, *events]
    result = net(rows)
    assert result == net(rows[::-1] + [dict(row) for row in rows])
    assert result["reason"]
    assert (result["status"], result["loss"], result["paid"], result["outstanding"]) == (
        status, 100, paid, 100 - paid)


def test_exact_large_kopecks():
    amount = 10**30
    assert net([dict(LOSS, amount=amount + 1), dict(PAY, amount=amount)])["outstanding"] == 1


def test_excess_compensation_is_not_closed():
    result = net([LOSS, dict(PAY, amount=101)])
    assert result["status"] == "hold" and result["outstanding"] is None
    assert result["loss"] == 100 and result["paid"] == 101


@pytest.mark.parametrize("rows", [
    None, [], [PAY], [LOSS, None], [LOSS, dict(LOSS, id="other")],
    [LOSS, PAY, dict(PAY, amount=99)], [LOSS, dict(PAY, id="l")],
    [LOSS, REV], [LOSS, PAY, dict(REV, parent="l")],
    [LOSS, PAY, dict(REV, parent=None)], [LOSS, dict(PAY, parent="p")],
    [LOSS, PAY, dict(PAY, id="p2", amount=50), REV, dict(REV, id="r2", amount=71)],
    [LOSS, dict(PAY, amount=True)], [LOSS, PAY, dict(PAY, amount=100.0)],
    [LOSS, dict(PAY, amount=0)], [LOSS, dict(PAY, amount=-1)],
    [LOSS, dict(PAY, id=" ")], [LOSS, dict(PAY, kind="other")],
])
def test_invalid_case_holds_without_balance(rows):
    result = net(rows)
    assert result["status"] == "hold" and result["reason"]
    assert result["loss"] is result["paid"] is result["outstanding"] is None

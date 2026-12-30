from tasks.native_finance.loss222 import loss


OPEN = dict(address="a:1:7", status="open", outstanding=8510, amount=20025,
            fees=dict(net=5235), charges=dict(forward=4025, reverse=1510, other=0, credit=300))
CLOSED = dict(address="b:1:8", status="closed", outstanding=None, amount=99999,
              fees=dict(net=200), charges=dict(forward=400, reverse=100, other=0, credit=300))


def test_cost_and_reverse_only_after_all_linked_credits():
    result = loss([OPEN, CLOSED])
    assert result["total"] == result["known"] == 13945
    assert result["avoidable"] == 1210
    assert result["note"]
    assert loss([dict(CLOSED, outstanding=0)])["avoidable"] == 0


def test_repeated_addresses_excluded_in_both_orders():
    for duplicate in (OPEN.copy(), dict(OPEN, outstanding=1)):
        for rows in ([OPEN, CLOSED, duplicate], [duplicate, OPEN, CLOSED]):
            result = loss(rows)
            assert result["total"] is result["avoidable"] is None
            assert result["known"] == 200


def test_incomplete_or_invalid_is_not_zero():
    assert loss([])["total"] is None
    for row in (None, {}, dict(OPEN, address=" "), dict(OPEN, status="hold"),
                dict(OPEN, status="review"), dict(CLOSED, outstanding=1)):
        assert loss([row, OPEN.copy() | {"address": "unique"}])["known"] == 13745
        assert loss([row])["total"] is None
    for invalid in (None, False, -1, 0.0, "0"):
        for row in (dict(OPEN, outstanding=invalid), dict(OPEN, fees=dict(net=invalid))):
            result = loss([row])
            assert result["known"] == 0
            assert result["total"] is result["avoidable"] is None


def test_missing_freight_detail_does_not_erase_verified_net():
    for charges in (None, {}, dict(reverse=10), dict(reverse=True, credit=0),
                    dict(reverse=10, credit=-1), dict(reverse=6000, credit=0)):
        result = loss([dict(OPEN, charges=charges)])
        assert result["total"] == 13745 and result["avoidable"] is None

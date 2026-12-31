from tasks.native_finance.match220 import match


ROW = dict(address="a:1:2", order="01", sku="002", qty=3, id="return", amount=999)
STOCK = dict(order="01", sku="002", kind="stock", value=3, id="s", ref="warehouse")
PAY = dict(STOCK, kind="payment", value=150, id="p", ref="payment")
REV = dict(STOCK, kind="reversal", value=50, id="r", ref="reversal")


def one(*events, row=ROW):
    return match([row], list(events))[row["address"]]


def test_no_inference_from_refund_or_near_matches():
    result = one(dict(STOCK, order="1"), dict(PAY, sku="2"))
    assert result == dict(status="review", reason=result["reason"], paid=None, missing=None, refs=[])
    assert result["reason"] and one() == result
    assert match([dict(order=None, sku=None)], []) == {}
    assert one(dict(STOCK, sku=None), row=dict(ROW, sku=None))["status"] == "review"


def test_net_payment_is_not_stock_evidence():
    result = one(REV, PAY)
    assert result["status"] == "review" and result["paid"] == 100
    assert result["missing"] is None and result["refs"] == ["reversal", "payment"]
    assert one(PAY, dict(REV, value=150))["paid"] == 0


def test_only_full_stock_closes():
    partial = dict(STOCK, value=1)
    result = one(partial, PAY)
    assert result["status"] == "review" and result["missing"] == 2
    full = one(partial, dict(STOCK, id="s2", value=2, ref="warehouse2"))
    assert full["status"] == "closed" and full["missing"] == 0 and full["paid"] is None
    assert one(STOCK, PAY)["status"] == "closed"
    assert one(STOCK, row=dict(ROW, qty=None))["missing"] is None


def test_invalid_or_conflicting_evidence_blocks_closure():
    for events in ([STOCK, STOCK], [STOCK, REV], [dict(STOCK, value=4)],
                   [dict(STOCK, value=True)], [dict(STOCK, ref="")],
                   [STOCK, dict(PAY, id=None)], [STOCK, dict(PAY, kind="refund")]):
        result = one(*events)
        assert result["status"] == "hold" and result["paid"] is result["missing"] is None


def test_ambiguity_blocks_both_owners():
    other = dict(ROW, address="b:1:2", id="other")
    for second, events in (
        (other, [STOCK]),
        (dict(other, order="02"), [STOCK, dict(STOCK, order="02")]),
        (dict(other, order="02", id=ROW["id"]), [STOCK]),
    ):
        results = match([ROW, second], events)
        assert len(results) == 2 and all(r["status"] == "hold" for r in results.values())
    assert match([ROW, ROW], [STOCK])[ROW["address"]]["status"] == "hold"

from tasks.native_finance.link215 import link


KEY = dict(market="ozon", store="01", sku="002", batch="003")
PLAN = dict(KEY, decision="move", qty=10, forecast=100, fee=5, donor_loss=0,
            start="2025-03-01", deadline="2025-03-05", end="2025-03-10")
ROW = dict(KEY, kind="transfer", qty=10, day=PLAN["deadline"], ref="move:1")


def check(rows, status, ref=None, plan=PLAN):
    result = link(plan, rows)
    assert result == dict(status=status, reason=result["reason"], ref=ref)
    assert any("а" <= c <= "я" for c in result["reason"])
    return result["reason"]


def test_inclusive_window_and_deadline():
    for day in (PLAN["start"], PLAN["deadline"]):
        check([dict(ROW, day=day)], "matched", ROW["ref"])
    for day in ("2025-03-06", PLAN["end"]):
        check([dict(ROW, day=day)], "late", ROW["ref"])
    check([dict(ROW, day="2025-02-28"), dict(ROW, day="2025-03-11")], "missing")


def test_exact_scope_and_kind():
    noise = [dict(ROW, market="yandex"), dict(ROW, store="1"), dict(ROW, sku="2"),
             dict(ROW, batch="3"), dict(ROW, kind="sale"), dict(ROW, kind="fee"),
             dict(ROW, kind="receipt")]
    check([], "missing")
    check(noise, "missing")
    check(noise + [ROW], "matched", ROW["ref"])


def test_fast_receipt_only_evidences_arrival():
    plan = dict(PLAN, decision="fast")
    check([ROW], "missing", plan=plan)
    for day, status in ((PLAN["start"], "matched"), (PLAN["end"], "late")):
        receipt = dict(ROW, kind="receipt", day=day, ref="arrival:2")
        reason = check([ROW, receipt], status, receipt["ref"], plan)
        assert "только поступление" in reason


def test_no_summing_or_picking_one_of_multiple_events():
    partial = dict(ROW, qty=4, ref="part:1")
    check([partial], "conflict")
    check([partial, dict(ROW, qty=6)], "conflict")
    check([ROW, partial], "conflict")
    check([ROW, dict(ROW, day=PLAN["end"], ref="move:2")], "conflict")


def test_invalid_evidence_cannot_match():
    for row in (dict(ROW, qty=10.0), dict(ROW, day="2025-03-00"), dict(ROW, ref=" ")):
        check([row], "conflict")
    check([dict(ROW, qty=True)], "conflict", plan=dict(PLAN, qty=1))

import pytest

from tasks.native_finance.balance216 import balance


SCOPE = dict(market="ozon", store="shop", sku="A", batch="B")
PLAN = dict(SCOPE, qty=10, start="2026-01-01", deadline="2026-01-05")
ROW = dict(SCOPE, qty=4, day=PLAN["start"], doc="D1", line=1, final=False, ref="R1")
CONFLICT = dict(status="conflict", received=None, delta=None, late=None)


def test_missing_is_not_zero():
    assert balance(PLAN, []) == dict(CONFLICT, status="missing")


@pytest.mark.parametrize("qty, final, status", [
    (0, False, "partial"), (4, False, "partial"), (10, False, "partial"),
    (11, False, "partial"), (0, True, "short"), (9, True, "short"),
    (10, True, "complete"), (11, True, "over"),
])
def test_closure_and_signed_delta(qty, final, status):
    row = dict(ROW, qty=qty, final=final, day=PLAN["deadline"])
    assert balance(PLAN, [row]) == dict(status=status, received=qty,
                                        delta=qty - 10, late=False)


def test_unique_lines_across_documents_in_any_order():
    second = dict(ROW, line=2, qty=1, ref="R2")
    last = dict(ROW, doc="D2", qty=5, ref="R3", day="2026-01-06", final=True)
    rows = [last, ROW, second, dict(last), dict(ROW)]
    expected = dict(status="complete", received=10, delta=0, late=True)
    assert balance(PLAN, rows) == balance(PLAN, rows[::-1]) == expected


@pytest.mark.parametrize("change", [
    {"qty": 5}, {"day": "2026-01-02"}, {"final": True}, {"ref": "other"},
])
def test_conflicting_replay(change):
    assert balance(PLAN, [ROW, dict(ROW, **change)]) == CONFLICT


@pytest.mark.parametrize("key", SCOPE)
def test_no_cross_scope(key):
    assert balance(PLAN, [ROW, dict(ROW, doc="D2", **{key: "other"})]) == CONFLICT


@pytest.mark.parametrize("change", [
    {"qty": -1}, {"qty": True}, {"qty": 4.0}, {"line": 0}, {"line": True},
    {"doc": " "}, {"ref": None}, {"final": 1}, {"day": "2025-12-31"},
    {"day": "2026-02-29"}, {"day": "20260103"},
])
def test_bad_receipt_rejects_whole_lot(change):
    assert balance(PLAN, [ROW, {**ROW, "doc": "D2", **change}]) == CONFLICT


@pytest.mark.parametrize("change", [
    {"qty": 0}, {"qty": True}, {"sku": ""}, {"start": "2026-01-06"},
    {"deadline": "2026-02-30"}, {"start": None},
])
def test_invalid_plan_even_without_receipts(change):
    assert balance(dict(PLAN, **change), []) == CONFLICT

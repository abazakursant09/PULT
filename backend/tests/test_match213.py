from copy import deepcopy

from tasks.native_finance.match213 import match


SCOPE = dict(market="ozon", store="123", sku="001", start="2024-02-01", end="2024-02-29")
PLAN = dict(SCOPE, batch="007", decision="move-1", deadline="2024-02-05")
BASE = dict(SCOPE, batch="008", ref="control:2", contribution=100, measured=True,
            independent=True, comparable=True, complete=True, treated=False)
FACT = dict(PLAN, revision=1, complete=True, applied_on=PLAN["deadline"],
            measured_through=PLAN["end"], ref="actual:4", contribution=150,
            expense=0, expense_ref="fees:2", donor_loss=1, donor_ref="donor:3",
            baseline=BASE)


def held(rows):
    result = match(PLAN, rows)
    assert result["status"] == "hold" and result["reason"] and result["actual"] is None


def test_exact_scope_before_revision():
    others = [dict(FACT, revision=9, **{key: value}) for key, value in
              dict(market="yandex", store="0123", sku="1", batch="7").items()]
    held(others)
    assert match(PLAN, others + [FACT]) == dict(status="ok", reason=None, actual=FACT)
    assert match(PLAN, [dict(others[0], revision=None), FACT])["actual"] == FACT


def test_latest_only_independent_of_order_and_exact_replays():
    new = dict(FACT, revision=10, applied_on=PLAN["start"], contribution=200)
    rows = [FACT, dict(FACT, complete=False), new, deepcopy(new)]
    before = deepcopy(rows)
    for order in (rows, rows[::-1]):
        assert match(PLAN, order) == dict(status="ok", reason=None, actual=new)
    assert rows == before


def test_conflicting_latest_including_nested_evidence():
    for change in (dict(ref="other"), dict(baseline=dict(BASE, contribution=90))):
        other = dict(FACT, **change)
        for rows in ([FACT, other], [other, FACT]):
            assert match(PLAN, rows) == dict(status="hold", reason="conflict", actual=None)
    held([FACT, dict(FACT, complete=1)])


def test_bad_latest_never_falls_back():
    for change in (dict(decision="move-2"), dict(start="2024-01-31"),
                   dict(deadline="2024-02-06"), dict(end="2024-02-28"),
                   dict(applied_on="2024-01-31"), dict(applied_on="2024-02-06"),
                   dict(applied_on="2024-02-30"), dict(ref=" "), dict(complete=False),
                   dict(measured_through="2024-02-28"), dict(baseline=None)):
        held([FACT, dict(FACT, revision=2, **change)])


def test_missing_or_unrankable_input():
    for rows in (None, [], [None], [{k: v for k, v in FACT.items() if k != "revision"}]):
        held(rows)
    for revision in (None, True, 0, -1, 2.0, "2"):
        held([FACT, dict(FACT, revision=revision)])

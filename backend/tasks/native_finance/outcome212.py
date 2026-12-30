"""One completed intervention and its matched, untreated control.

plan and actual: market, store, sku, batch, decision, start, deadline, end.
Dates are ISO calendar days; start..deadline is the permitted action window,
start..end the matched measurement period, inclusive.
actual: complete=True, applied_on, measured_through, ref, contribution,
expense, expense_ref, donor_loss, donor_ref, baseline.
baseline: same market/store/sku/start/end, distinct batch and ref, contribution,
measured=True, independent=True, comparable=True, complete=True, treated=False.
Contributions are signed integer kopecks for comparable whole volumes after
ordinary costs, BEFORE intervention expense and donor loss. Both deductions
require explicit nonnegative kopecks and evidence, including confirmed zeros.
Evidence identifiers and attestations must be verified by the caller.
"""
from datetime import date


def _hold(reason):
    return dict(status="hold", reason=reason, net=None)


def _text(value):
    return isinstance(value, str) and bool(value) and value.strip() == value


def _day(value):
    if not _text(value) or date.fromisoformat(value).isoformat() != value:
        raise ValueError
    return value


def outcome(plan, actual) -> dict:
    if not isinstance(plan, dict) or not isinstance(actual, dict):
        return _hold("missing_input")
    if plan.get("market") not in ("wildberries", "ozon", "yandex"):
        return _hold("invalid_market")
    shared = ("market", "store", "sku", "start", "end")
    for field in shared + ("batch", "decision", "deadline"):
        if not _text(plan.get(field)) or actual.get(field) != plan[field]:
            return _hold("mismatch_" + field)
    if actual.get("complete") is not True or not _text(actual.get("ref")):
        return _hold("incomplete_actual")
    try:
        start, deadline, end = (_day(plan[k]) for k in ("start", "deadline", "end"))
        applied = _day(actual.get("applied_on"))
        through = _day(actual.get("measured_through"))
    except ValueError:
        return _hold("invalid_date")
    if not start <= applied <= deadline <= end:
        return _hold("outside_window")
    if through != end:
        return _hold("period_mismatch")

    base = actual.get("baseline")
    if not isinstance(base, dict) or any(base.get(k) != plan[k] for k in shared):
        return _hold("unmatched_baseline")
    if (any(base.get(k) is not True for k in ("measured", "independent", "comparable", "complete"))
            or base.get("treated") is not False
            or any(not _text(base.get(k)) or base[k] == actual[k] for k in ("batch", "ref"))):
        return _hold("unproven_baseline")
    if any(type(row.get("contribution")) is not int for row in (actual, base)):
        return _hold("missing_contribution")
    for amount, source in (("expense", "expense_ref"), ("donor_loss", "donor_ref")):
        if type(actual.get(amount)) is not int or actual[amount] < 0 or not _text(actual.get(source)):
            return _hold("unproven_" + amount)
    net = actual["contribution"] - base["contribution"] - actual["expense"] - actual["donor_loss"]
    return dict(status="ok", reason=None, net=net)

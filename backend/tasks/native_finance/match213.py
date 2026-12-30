"""Select the latest full outcome212 actual for one batch."""
from .outcome212 import outcome


def _hold(reason):
    return dict(status="hold", reason=reason, actual=None)


def match(plan, rows) -> dict:
    if not isinstance(plan, dict) or not isinstance(rows, list):
        return _hold("missing_input")

    scope = ("market", "store", "sku", "batch")
    latest = []
    for row in rows:
        if not isinstance(row, dict):
            return _hold("invalid_row")
        if any(row.get(key) != plan.get(key) for key in scope):
            continue
        revision = row.get("revision")
        if type(revision) is not int or revision < 1:
            return _hold("invalid_revision")
        if not latest or revision > latest[0]["revision"]:
            latest = [row]
        elif revision == latest[0]["revision"]:
            latest.append(row)

    if not latest:
        return _hold("missing_actual")
    actual = latest[0]
    if any(row != actual for row in latest):
        return _hold("conflict")
    # Equal dictionaries can still differ in evidence types (True == 1).
    for row in latest:
        result = outcome(plan, row)
        if result["status"] != "ok":
            return _hold(result["reason"])
    return dict(status="ok", reason=None, actual=actual)

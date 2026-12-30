from datetime import date


_SCOPE = ("market", "store", "sku", "batch")


def _text(value):
    return type(value) is str and bool(value) and value.strip() == value


def _day(value):
    try:
        return _text(value) and date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def balance(plan: dict, rows: list[dict]) -> dict:
    """Reconcile independent accepted receipt lines for one planned lot."""
    conflict = dict(status="conflict", received=None, delta=None, late=None)
    if not isinstance(plan, dict) or not isinstance(rows, list):
        return conflict
    if not all(_text(plan.get(k)) for k in _SCOPE):
        return conflict
    target = plan.get("qty")
    start, deadline = plan.get("start"), plan.get("deadline")
    if type(target) is not int or target <= 0:
        return conflict
    if not _day(start) or not _day(deadline) or start > deadline:
        return conflict
    if not rows:
        return dict(conflict, status="missing")

    receipts = {}
    for row in rows:
        if not isinstance(row, dict) or any(row.get(k) != plan[k] for k in _SCOPE):
            return conflict
        doc, line, ref = row.get("doc"), row.get("line"), row.get("ref")
        qty, day, final = row.get("qty"), row.get("day"), row.get("final")
        if not _text(doc) or not _text(ref) or type(line) is not int or line <= 0:
            return conflict
        if type(qty) is not int or qty < 0 or type(final) is not bool:
            return conflict
        if not _day(day) or day < start:
            return conflict
        receipt = (qty, day, final, ref)
        if receipts.setdefault((doc, line), receipt) != receipt:
            return conflict

    received = sum(qty for qty, _, _, _ in receipts.values())
    delta = received - target
    late = any(day > deadline for _, day, _, _ in receipts.values())
    status = "partial"
    if any(final for _, _, final, _ in receipts.values()):
        status = "short" if delta < 0 else "over" if delta > 0 else "complete"
    return dict(status=status, received=received, delta=delta, late=late)

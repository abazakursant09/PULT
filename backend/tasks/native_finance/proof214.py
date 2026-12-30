"""Arrival evidence only: available is a calendar day, never a stock count."""
from .lead210 import _day


def proof(plan, rows) -> str:
    if not isinstance(plan, dict) or not isinstance(rows, (list, tuple)):
        return "missing"
    scope = ("market", "store", "sku", "batch")
    if plan.get("market") not in ("wildberries", "ozon", "yandex"):
        return "missing"
    if any(not isinstance(plan.get(k), str) or not plan[k].strip()
           or plan[k].strip() != plan[k] for k in scope):
        return "missing"
    start, deadline = _day(plan.get("start")), _day(plan.get("deadline"))
    if not start or not deadline or start > deadline:
        return "missing"

    evidence = {(_day(row.get("available")), row.get("complete") is True)
                for row in rows if isinstance(row, dict)
                and all(row.get(k) == plan[k] for k in scope)}
    if len(evidence) > 1:
        return "conflict"
    if not evidence:
        return "missing"
    available, complete = evidence.pop()
    if not complete or not available or available < start:
        return "missing"
    return "late" if available > deadline else "confirmed"

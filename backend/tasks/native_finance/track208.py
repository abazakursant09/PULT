"""One purchase position, one batch. No persistence or cash-flow inference.

Both sides: market, store, sku, batch (exact strings), start/end (ISO dates),
qty (positive integer units purchased). Plan: gain (positive net forecast
per unit in kopecks). Each actual is a replacement snapshot: complete=True,
net (signed integer kopecks after all costs for the entire batch), revision
("r1", "r2", ... or "1", "2", ...). Revenue is never a substitute for net.
"""
import re
from datetime import date


def _hold(reason, **details):
    return dict(status="hold", reason=reason, **details)


def track(plan, actuals) -> dict:
    """Compare the latest complete revision against the unchanged purchase plan."""
    if not isinstance(plan, dict) or plan.get("market") not in ("wildberries", "ozon", "yandex"):
        return _hold("invalid_plan")
    keys = ("market", "store", "sku", "start", "end", "batch")
    for key in keys:
        value = plan.get(key)
        if not isinstance(value, str) or not value or value != value.strip():
            return _hold("invalid_plan", field=key)
    try:
        start, end = (date.fromisoformat(plan[k]) for k in ("start", "end"))
    except ValueError:
        return _hold("invalid_period")
    if start > end or start.isoformat() != plan["start"] or end.isoformat() != plan["end"]:
        return _hold("invalid_period")
    if any(type(plan.get(k)) is not int or plan[k] <= 0 for k in ("qty", "gain")):
        return _hold("invalid_plan")
    if not isinstance(actuals, (list, tuple)) or not actuals:
        return _hold("missing_actual")

    versions = {}
    prefix = None
    for row in actuals:
        if not isinstance(row, dict):
            return _hold("invalid_actual")
        for key in keys + ("qty",):
            if type(row.get(key)) is not type(plan[key]) or row[key] != plan[key]:
                return _hold("mismatch", field=key)
        if row.get("complete") is not True or type(row.get("net")) is not int:
            return _hold("incomplete_net")
        revision = row.get("revision")
        match = isinstance(revision, str) and re.fullmatch(r"(r?)([1-9][0-9]{0,17})", revision)
        if not match or (prefix is not None and prefix != match[1]):
            return _hold("invalid_revision")
        prefix, number = match[1], int(match[2])
        if versions.setdefault(number, row["net"]) != row["net"]:
            return _hold("conflict", revision=revision)

    for expected, number in enumerate(sorted(versions), 1):
        if expected != number:
            return _hold("gap", missing=f"{prefix}{expected}")
    latest = len(versions)
    forecast = plan["qty"] * plan["gain"]
    net = versions[latest]
    return dict(status="ok", revision=f"{prefix}{latest}", repeats=len(actuals) - latest,
                forecast=forecast, net=net, variance=net - forecast)

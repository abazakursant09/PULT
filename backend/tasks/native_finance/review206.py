"""Compare one completed revision with two whole-lot scenarios, in kopecks."""
from datetime import date


def _text(value):
    return isinstance(value, str) and bool(value) and value == value.strip()


def review(plan, actual):
    if not isinstance(plan, dict) or not isinstance(actual, dict):
        return None
    if actual.get("complete") is not True or not _text(actual.get("revision")):
        return None
    if plan.get("market") not in ("wildberries", "ozon", "yandex"):
        return None
    for key in ("market", "store", "sku", "start", "end"):
        if not _text(plan.get(key)) or plan[key] != actual.get(key):
            return None
    try:
        start, end = date.fromisoformat(plan["start"]), date.fromisoformat(plan["end"])
    except ValueError:
        return None
    if start > end or start.isoformat() != plan["start"] or end.isoformat() != plan["end"]:
        return None
    for key in ("qty", "price"):
        if type(plan.get(key)) is not int or type(actual.get(key)) is not int:
            return None
        if plan[key] <= 0 or plan[key] != actual[key]:
            return None
    net, now, later = actual.get("net"), plan.get("now"), plan.get("later")
    if any(type(n) is not int for n in (net, now, later)):
        return None
    return {"delta": net - later, "variance": net - now}

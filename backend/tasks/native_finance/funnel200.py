"""Normalized cohort observations only. No marketplace file format is implied."""

from collections.abc import Iterable, Mapping
from datetime import date

STAGES = ("impressions", "clicks", "cart", "orders", "buyouts")
_SCOPE = ("market", "store", "start", "end", "cohort", "unit", "sku")
_CHECK = {
    "clicks": "Сопоставьте обложку и цену в выдаче с карточкой товара.",
    "cart": "Проверьте доступность вариантов и условия доставки в карточке.",
    "orders": "Сверьте цену и срок доставки в корзине с карточкой.",
    "buyouts": "Разделите заказы на ожидающие, отменённые и невыкупленные.",
}


def _scope(row):
    if not isinstance(row, Mapping):
        raise ValueError("invalid observation")
    result = {}
    for key in _SCOPE:
        value = row.get(key)
        if not isinstance(value, str) or not value or value.strip() != value:
            raise ValueError(f"invalid {key}")
        result[key] = value
    for key in ("start", "end"):
        if date.fromisoformat(result[key]).isoformat() != result[key]:
            raise ValueError("invalid period")
    if result["start"] > result["end"]:
        raise ValueError("reversed period")
    if result["unit"] not in ("unique_users", "unique_sessions"):
        raise ValueError("expected distinct members, not raw events")
    return result


def _percent(part, total):
    # Round half up in hundredths of a percentage point, without floats.
    if not total:
        return None
    bp = (part * 20000 + total) // (2 * total)
    return f"{bp // 100}.{bp % 100:02d}"


def calculate_funnel(rows: Iterable[Mapping]) -> dict:
    """One observation per stage; confirmed=True certifies nested membership.

    Count each distinct member once per stage within the same attribution
    window. Aggregate counts alone cannot prove membership. Missing evidence
    holds the whole funnel; inconsistent evidence is rejected.
    """
    scope = None
    counts = dict.fromkeys(STAGES)
    seen = set()
    for row in rows:
        current = _scope(row)
        if scope is None:
            scope = current
        for key in _SCOPE:
            if current[key] != scope[key]:
                raise ValueError(f"mixed {key}")
        stage = row.get("stage")
        if stage not in STAGES or stage in seen:
            raise ValueError("unknown or duplicate stage")
        seen.add(stage)
        count = row.get("count")
        if count is not None and (type(count) is not int or count < 0):
            raise ValueError("invalid count")
        if row.get("confirmed") is True:
            counts[stage] = count

    known = [n for n in counts.values() if n is not None]
    if any(b > a for a, b in zip(known, known[1:])):
        raise ValueError("not a nested cohort")
    missing = [k for k in STAGES if counts[k] is None]
    result = dict(scope=scope, counts=counts, missing=missing, steps=[], priority=None,
                  status="HOLD" if missing else "OK")
    if missing:
        return result

    for source, target in zip(STAGES, STAGES[1:]):
        a, b = counts[source], counts[target]
        result["steps"].append(dict(source=source, target=target, lost=a-b,
                                    conversion_pct=_percent(b, a)))
    # Largest absolute drop, earliest on ties. Not a forecast of lost sales.
    first = max(result["steps"], key=lambda step: step["lost"])
    if first["lost"]:
        result["priority"] = {**first, "check": _CHECK[first["target"]]}
    return result


def compare_skus(groups: Iterable[Iterable[Mapping]]) -> dict:
    """Side-by-side comparison without summing overlapping audiences."""
    reference = None
    by_sku = {}
    for rows in groups:
        result = calculate_funnel(rows)
        scope = result["scope"]
        if scope is None:
            raise ValueError("missing SKU scope")
        common = {k: v for k, v in scope.items() if k != "sku"}
        if reference is not None and common != reference:
            raise ValueError("incomparable cohorts")
        reference = common
        if scope["sku"] in by_sku:
            raise ValueError("duplicate SKU")
        by_sku[scope["sku"]] = result
    if len(by_sku) < 2:
        raise ValueError("need at least two SKUs")
    ready = all(item["status"] == "OK" for item in by_sku.values())
    return {"status": "OK" if ready else "HOLD", "by_sku": by_sku}

"""Rank suppliers by historical spend per usable unit, in kopecks."""


def rating(rows: list) -> list[dict]:
    if not isinstance(rows, list):
        return []
    seen = {}
    totals = {}
    for row in rows:
        if not isinstance(row, dict):
            return []
        supplier, batch = row.get("supplier"), row.get("batch")
        if not all(isinstance(v, str) and v and v == v.strip() for v in (supplier, batch)):
            return []
        total, good = row.get("total"), row.get("good")
        if not all(type(v) is int and v >= 0 for v in (total, good)):
            return []
        facts = (supplier, total, good)
        if batch in seen:
            if seen[batch] != facts:
                return []
            continue
        seen[batch] = facts
        spend, units, count = totals.get(supplier, (0, 0, 0))
        totals[supplier] = spend + total, units + good, count + 1

    # Failed batches still cost money, but zero total yield has no unit price.
    result = [
        dict(supplier=name, unit=(spend + units - 1) // units, batches=count)
        for name, (spend, units, count) in totals.items() if units
    ]
    return sorted(result, key=lambda item: (item["unit"], item["supplier"]))

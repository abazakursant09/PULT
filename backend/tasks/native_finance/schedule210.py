"""Separate purchase calendars per marketplace and store. Unit costs in kopecks."""
from datetime import date


def schedule(rows):
    """One position per (market, store, day, SKU); never sum conflicting versions."""
    positions = {}
    hold = []
    for row in rows:
        identity = tuple(row.get(k) for k in ("market", "store", "sku"))
        if not all(isinstance(s, str) and s.strip() for s in identity):
            hold.append({**row, "reason": "Уточните площадку, магазин и SKU."})
            continue
        market, store, sku = (s.strip() for s in identity)
        day = row.get("order")
        try:
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError
        except (TypeError, ValueError):
            hold.append({**row, "reason": row.get("reason") or "Уточните дату заказа."})
            continue
        key = (day, market, store, sku)
        qty, cost = row.get("qty"), row.get("cost")
        # Keep invalid variants in the group so they cannot silently lose to
        # a valid-looking duplicate. A different note is not a second order.
        versions = positions.setdefault(key, {})
        if type(qty) is not int or qty <= 0 or type(cost) is not int or cost <= 0:
            versions.setdefault(None, row)
        else:
            versions.setdefault((qty, cost), row)

    groups = {}
    for (day, market, store, sku), versions in sorted(positions.items()):
        if len(versions) > 1 or None in versions:
            reason = ("Расходятся количество или цена одного SKU на дату заказа."
                      if len(versions) > 1 else "Уточните количество и цену за единицу.")
            hold.extend({**row, "reason": reason} for row in versions.values())
            continue
        (qty, cost), row = next(iter(versions.items()))
        group = groups.setdefault((day, market, store), dict(date=day, lines=[], spent=0))
        group["lines"].append({**row, "market": market, "store": store, "sku": sku})
        group["spent"] += qty * cost
    return dict(dated=list(groups.values()), hold=hold)

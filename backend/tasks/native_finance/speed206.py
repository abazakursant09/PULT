"""Observed sell-through time at a single price and promotion regime."""
from datetime import date


def speed(qty, samples):
    """Estimate days for qty at the observed price only. Include zero-sale days."""
    if type(qty) is not int or qty <= 0 or not isinstance(samples, list) or len(samples) < 2:
        return None
    periods = []
    conditions = set()
    total_days = total_units = 0
    for row in samples:
        if not isinstance(row, dict) or row.get("available") is not True:
            return None
        price, units, days = (row.get(k) for k in ("price", "units", "days"))
        if any(type(n) is not int for n in (price, units, days)) or min(price, days) <= 0 or units < 0:
            return None
        keys = tuple(row.get(k) for k in ("market", "store", "sku", "promo"))
        if any(not isinstance(k, str) or not k.strip() for k in keys):
            return None
        conditions.add((price, *keys))
        if len(conditions) != 1:
            return None
        try:
            start = date.fromisoformat(row.get("start"))
        except (ValueError, TypeError):
            return None
        end = start.toordinal() + days - 1
        if start.isoformat() != row["start"] or end > date.max.toordinal():
            return None
        periods.append((start.toordinal(), end))
        total_days += days
        total_units += units

    periods.sort()
    if not total_units or any(a[1] >= b[0] for a, b in zip(periods, periods[1:])):
        return None
    return (qty * total_days + total_units - 1) // total_units

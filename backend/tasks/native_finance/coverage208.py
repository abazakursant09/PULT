"""Calendar availability for one SKU in a single store's stock snapshots."""
from datetime import date


def _day(value):
    if type(value) is date:
        return value
    if isinstance(value, str):
        try:
            parsed = date.fromisoformat(value)
            if parsed.isoformat() == value:
                return parsed
        except ValueError:
            pass
    return None


def coverage(rows, start, end, sku) -> int | None:
    start, end = _day(start), _day(end)
    if not start or not end or start > end or not isinstance(sku, str) or not sku.strip():
        return None
    daily = {}
    for row in rows or ():
        if not isinstance(row, dict):
            return None
        if row.get("sku") != sku:
            continue
        day = _day(row.get("date"))
        if day is None:
            return None
        if not start <= day <= end:
            continue
        name, units = row.get("warehouse"), row.get("available")
        if not isinstance(name, str) or type(units) is not int or units < 0:
            return None
        warehouse = " ".join(name.casefold().split())
        snapshot = daily.setdefault(day, {})
        if not warehouse or warehouse in snapshot:
            return None
        snapshot[warehouse] = units

    if len(daily) != (end - start).days + 1:
        return None
    warehouses = daily[start].keys()
    if any(snapshot.keys() != warehouses for snapshot in daily.values()):
        return None
    return sum(sum(snapshot.values()) > 0 for snapshot in daily.values())

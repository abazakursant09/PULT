"""Distinguish confirmed zero stock from incomplete daily observations."""
from datetime import timedelta

from .coverage208 import _day, coverage


def calendar(rows, start, end, sku):
    start, end = _day(start), _day(end)
    unknown = dict(availableDays=None, missing=[], absent=[])
    if (not start or not end or not 0 <= (end - start).days < 366
            or not isinstance(sku, str) or not sku.strip()):
        return unknown

    daily = {start + timedelta(days=i): [] for i in range((end - start).days + 1)}
    warehouses = set()
    for row in rows or ():
        if not isinstance(row, dict):
            return unknown
        if row.get('sku') != sku:
            continue
        day = _day(row.get('date'))
        if day is None:
            return unknown
        if day not in daily:
            continue
        daily[day].append(row)
        name = row.get('warehouse')
        if isinstance(name, str) and name.strip():
            warehouses.add(' '.join(name.casefold().split()))

    missing, absent = [], []
    for day, snapshot in daily.items():
        # With duplicates rejected by coverage, equal size proves the whole
        # warehouse union is represented, even if day one was incomplete.
        count = coverage(snapshot, day, day, sku)
        if count is None or len(snapshot) != len(warehouses):
            missing.append(day.isoformat())
        elif count == 0:
            absent.append(day.isoformat())
    return dict(availableDays=None if missing else len(daily) - len(absent),
                missing=missing, absent=absent)

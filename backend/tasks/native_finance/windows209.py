from datetime import date


def _day(value):
    day = date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError
    return day.toordinal()


def windows(rows, end) -> list[dict]:
    """Select the contiguous suffix ending exactly on end, with inclusive dates."""
    versions, periods = {}, {}
    scope = None
    try:
        target = _day(end)
        for row in rows:
            if not isinstance(row, dict):
                return []
            identity = tuple(row.get(k) for k in ("market", "store", "sku"))
            if scope is not None and identity != scope:
                return []
            scope = identity
            start, stop = _day(row["start"]), _day(row["end"])
            rev, sold = row["revision"], row["sold"]
            if (start > stop or type(sold) is not int or sold < 0
                    or not isinstance(rev, str) or not rev.strip()):
                return []
            if versions.setdefault(rev, row) != row:
                return []
            # Input order, not the lexical order of opaque revision identifiers.
            periods[start, stop] = row
    except (TypeError, ValueError, KeyError):
        return []

    previous = 0
    by_end = {}
    for start, stop in sorted(periods):
        if start <= previous:
            return []
        previous = stop
        by_end[stop] = (start, periods[start, stop])

    chain = []
    while target in by_end:
        start, row = by_end[target]
        chain.append(dict(row))
        target = start - 1
    return chain[::-1]

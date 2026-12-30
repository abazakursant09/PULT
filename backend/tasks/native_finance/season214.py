from calendar import monthrange
from datetime import date


def season(periods) -> int | None:
    """Lower median of prior full months matching the final month and day count."""
    if not isinstance(periods, list) or not periods:
        return None

    sales = {}
    for row in periods:
        if not isinstance(row, dict) or type(row.get("sold")) is not int:
            return None
        try:
            start = date.fromisoformat(row["start"])
            end = date.fromisoformat(row["end"])
        except (KeyError, TypeError, ValueError):
            return None
        if start.isoformat() != row["start"] or end.isoformat() != row["end"]:
            return None
        if start.day != 1 or end != start.replace(day=monthrange(start.year, start.month)[1]):
            return None
        if end in sales and sales[end] != row["sold"]:
            return None
        sales[end] = row["sold"]

    reference = end
    if max(sales) > reference:
        return None
    matches = sorted(
        sold for month, sold in sales.items()
        if month.year < reference.year and month.month == reference.month
        and month.day == reference.day
    )
    return matches[(len(matches) - 1) // 2] if len(matches) >= 2 else None

"""Merge parsed supplier prices across shops, retaining the first source per tier."""

_KEY = ("supplier", "article", "unit", "minimum")


def catalog(rows: list) -> list[dict] | None:
    if not isinstance(rows, list):
        return None
    tiers = {}
    for row in rows:
        if not isinstance(row, dict):
            return None
        if not all(isinstance(row.get(k), str) and row[k].strip()
                   for k in ("supplier", "article", "unit", "ref")):
            return None
        if not all(type(row.get(k)) is int and row[k] > 0 for k in ("minimum", "price")):
            return None
        key = tuple(row[k] for k in _KEY)
        if key in tiers:
            if tiers[key]["price"] != row["price"]:
                return None
            continue
        tiers[key] = {k: row[k] for k in (*_KEY, "price", "ref")}
    return list(tiers.values())

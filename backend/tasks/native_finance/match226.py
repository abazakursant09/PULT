"""Resolve supplier price tiers through explicit store-scoped SKU links."""


def _text(value):
    return isinstance(value, str) and bool(value) and value == value.strip()


def match(rows, links, market, store, sku, unit) -> list[dict] | None:
    if not isinstance(rows, list) or not isinstance(links, list):
        return None
    if not all(_text(v) for v in (market, store, sku, unit)):
        return None

    targets = {}
    for link in links:
        if not isinstance(link, dict):
            return None
        if (link.get("market"), link.get("store"), link.get("unit")) != (market, store, unit):
            continue
        key = link.get("supplier"), link.get("article")
        target = link.get("sku")
        if not all(_text(v) for v in (*key, target)):
            return None
        targets.setdefault(key, []).append(target)

    # Inspect all destinations before filtering: a second SKU makes the link ambiguous.
    selected = {key for key, values in targets.items() if sku in values}
    if any(len(targets[key]) != 1 for key in selected):
        return None

    quotes = []
    seen = set()
    for row in rows:
        if not isinstance(row, dict):
            return None
        if row.get("unit") != unit:
            continue
        key = row.get("supplier"), row.get("article")
        if not all(_text(v) for v in key):
            return None
        if key not in selected:
            continue
        price, minimum = row.get("price"), row.get("minimum")
        if (type(price) is not int or price <= 0 or type(minimum) is not int
                or minimum <= 0 or not _text(row.get("ref"))):
            return None
        tier = key, minimum
        if tier in seen:
            return None
        seen.add(tier)
        quotes.append(row.copy())
    return quotes

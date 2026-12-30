def demand(rows: list) -> list[dict] | None:
    """Combine local demand once per marketplace, store and SKU."""
    if not isinstance(rows, list):
        return None
    seen, groups = {}, {}
    for row in rows:
        if not isinstance(row, dict):
            return None
        for field in ("market", "store", "sku", "product", "unit"):
            value = row.get(field)
            if not isinstance(value, str) or not value or value.strip() != value:
                return None
        qty = row.get("qty")
        if type(qty) is not int or qty < 0:
            return None

        scope = row["market"], row["store"], row["sku"]
        if scope in seen:
            if seen[scope] != row:
                return None
            continue
        seen[scope] = row

        key = row["product"], row["unit"]
        if key not in groups:
            groups[key] = dict(product=row["product"], unit=row["unit"], qty=0, parts=[])
        groups[key]["qty"] += qty
        groups[key]["parts"].append(row)
    return list(groups.values())

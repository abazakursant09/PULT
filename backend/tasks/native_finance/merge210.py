"""Merge already parsed stock snapshots of a single store without adding quantities."""


def merge(groups) -> list[dict] | None:
    """Keep the first source reference. Only ref may differ for the same key."""
    seen = {}
    for group in groups:
        for row in group:
            key = tuple(row.get(field) for field in ("sku", "date", "warehouse"))
            if any(not isinstance(value, str) or not value.strip() for value in key):
                return None
            previous = seen.get(key)
            if previous is None:
                seen[key] = row.copy()
                continue
            if previous.keys() - {"ref"} != row.keys() - {"ref"}:
                return None
            for name, value in row.items():
                if name != "ref" and (type(previous[name]) is not type(value) or previous[name] != value):
                    return None
    return list(seen.values())

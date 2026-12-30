"""Compare observed free stock, never allocate store sales to warehouses."""
from datetime import date


def _day(value):
    parsed = date.fromisoformat(value)
    if parsed.isoformat() != value or parsed > date.today():
        raise ValueError
    return parsed


def _snapshots(rows):
    first = rows[0]
    start, end = _day(first["start"]), _day(first["end"])
    snapshots = {}
    names = {}
    for row in rows:
        if any(row.get(k) != first.get(k)
               for k in ("market", "sku", "start", "end", "sold", "days", "store", "store_id")):
            raise ValueError
        day = _day(row["date"])
        if not start <= day <= end:
            raise ValueError
        if not all(isinstance(row.get(k), str) and row[k].strip() for k in ("warehouse", "ref")):
            raise ValueError
        name = " ".join(row["warehouse"].split())
        key = name.casefold()
        if key in {"итого", "всего", "все склады"}:
            raise ValueError
        names[key] = min(names.get(key, name), name)
        for field in ("available", "reserved", "incoming", "sold", "days"):
            value = row.get(field)
            if value is None and field != "available":
                continue
            if type(value) is not int or value < 0:
                raise ValueError
        if row.get("days") is not None and row["days"] != (end - start).days + 1:
            raise ValueError
        stock = row["available"], row.get("reserved"), row.get("incoming")
        snapshot = snapshots.setdefault(day, {})
        if snapshot.setdefault(key, stock) != stock:
            raise ValueError
    if end not in snapshots or any(s.keys() != names.keys() for s in snapshots.values()):
        raise ValueError
    return snapshots, names, end


def assess(rows) -> list[str]:
    """One already scoped store and SKU. A missing warehouse is not a zero."""
    if not rows or not all(isinstance(row, dict) for row in rows):
        return []
    sku = rows[0].get("sku")
    if not isinstance(sku, str) or not sku.strip() or any(r.get("sku") != sku for r in rows):
        return []
    prefix = f"SKU {sku} · "
    if rows[0].get("market") not in ("ozon", "yandex"):
        return [prefix + "Для сравнения складов нужен подтверждённый свободный остаток."]
    try:
        snapshots, names, end = _snapshots(rows)
    except (KeyError, TypeError, ValueError):
        return [prefix + "Сверьте период, склады и свободные остатки на каждую дату, включая конец периода."]
    if len(snapshots) < 2 or len(names) < 2:
        return [prefix + "Сравните одни и те же склады минимум на двух датах."]

    # Non-overlapping ranges give a conservative, order-independent comparison.
    # Do not infer demand, surplus or continuity between snapshots.
    bounds = {}
    for key in names:
        values = [s[key][0] for s in snapshots.values()]
        bounds[key] = min(values), max(values)
    low = min(names, key=lambda k: (bounds[k][1], snapshots[end][k][0], k))
    high = min(names, key=lambda k: (-bounds[k][0], -snapshots[end][k][0], k))
    if bounds[low][1] >= bounds[high][0]:
        return [prefix + "Устойчивый перекос свободных остатков не подтверждён."]
    check = "срок поступления" if snapshots[end][low][2] else "план пополнения"
    return [
        prefix + f"Сначала проверьте «{names[low]}»: на всех срезах ({len(snapshots)}) "
        f"свободный остаток ниже, чем на «{names[high]}» ({bounds[low][1]} шт. максимум против "
        f"{bounds[high][0]} шт. минимум).",
        f"До закупки сверьте {check}, спрос на обоих складах и стоимость перемещения.",
    ]

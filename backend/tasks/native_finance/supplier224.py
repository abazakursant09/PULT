"""Repeated defects for one SKU, without attributing their cause."""


def supplier(rows: list) -> str:
    if not isinstance(rows, list):
        return ""
    affected = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        name, batch = row.get("supplier"), row.get("batch")
        if not all(isinstance(v, str) and v.strip() for v in (name, batch)):
            continue
        inspected, defects = row.get("inspected"), row.get("defects")
        if type(inspected) is not int or type(defects) is not int or not 0 < defects <= inspected:
            continue
        affected.setdefault(name.strip(), set()).add(batch.strip())

    repeated = [f"«{name}» — {len(batches)}" for name, batches in sorted(affected.items())
                if len(batches) >= 2]
    if not repeated:
        return ""
    return ("Проверьте повторяющиеся дефекты. Число партий с дефектами по поставщикам: "
            + "; ".join(repeated) + ". Причина дефектов не установлена.")

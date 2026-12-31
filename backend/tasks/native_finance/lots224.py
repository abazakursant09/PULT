"""Один SKU и единый метод проверки обеспечивает вызывающая сторона."""
from fractions import Fraction


def lots(rows: list) -> str:
    """Сравнить наблюдаемые доли в партиях с минимум 30 проверенными единицами."""
    if not isinstance(rows, list):
        return ""
    seen = {}
    rates = []
    for row in rows:
        if row is None:
            continue
        if not isinstance(row, dict):
            return ""
        supplier, batch = row.get("supplier"), row.get("batch")
        if any(not isinstance(s, str) or not s.strip() for s in (supplier, batch)):
            return ""
        supplier, batch = supplier.strip(), batch.strip()
        inspected, defects = row.get("inspected"), row.get("defects")
        if type(inspected) is not int or type(defects) is not int or not 0 <= defects <= inspected:
            return ""
        record = supplier, inspected, defects
        if batch in seen:
            if seen[batch] != record:
                return ""
            continue
        seen[batch] = record
        if inspected >= 30:
            rates.append((Fraction(defects, inspected), batch))

    if len(rates) < 2:
        return ""
    high, low = max(rates), min(rates)
    if high[0] == low[0]:
        return ""

    def describe(rate, batch):
        supplier, inspected, defects = seen[batch]
        percent = f"{float(rate):.2%}".replace(".", ",")
        return f"партия «{batch}» ({supplier}) — {percent} ({defects} из {inspected})"

    return (f"Доля дефектов среди проверенных единиц: {describe(*high)}; "
            f"{describe(*low)}.")

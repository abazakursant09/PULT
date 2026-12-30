from fractions import Fraction


def compare(rows: list) -> dict:
    """Rank full lot costs per usable unit, rounding only the final saving."""
    if not isinstance(rows, list) or len(rows) < 2:
        return dict(winner=None, saving=None, note="Нужны предложения хотя бы двух поставщиков.")

    costs = {}
    for row in rows:
        if not isinstance(row, dict):
            return dict(winner=None, saving=None, note="Не хватает данных по поставщику.")
        name = row.get("supplier")
        total, good, price = (row.get(k) for k in ("total", "good", "price"))
        if (not isinstance(name, str) or not name.strip() or name.strip() in costs
                or any(type(v) is not int for v in (total, good, price))
                or total < 0 or good <= 0 or price < 0):
            return dict(winner=None, saving=None,
                        note="Проверьте поставщиков, цены, затраты и количество годных единиц.")
        costs[name.strip()] = Fraction(total, good)

    first, second = sorted(costs, key=costs.get)[:2]
    gap = costs[second] - costs[first]
    if not gap:
        return dict(winner=None, saving=None, note="Минимальная стоимость годной единицы одинакова у нескольких поставщиков.")
    return dict(winner=first, saving=gap.numerator // gap.denominator,
                note=f"Экономия на годную единицу относительно поставщика «{second}», в целых копейках.")

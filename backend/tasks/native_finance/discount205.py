"""Scenario for selling the same units now or later. All money is integer kopecks."""

_FIELDS = {
    "extra": "объём в штуках (> 0)",
    "cost": "себестоимость за штуку",
    "price": "обычную цену за штуку",
    "fee_bps": "комиссию (0–9999 б. п.)",
    "variable": "прочие расходы за штуку",
    "storage": "избегаемое хранение за весь объём",
}


def _rub(value):
    whole, fraction = divmod(abs(value), 100)
    return f"{'-' if value < 0 else ''}{whole},{fraction:02d} ₽"


def assess(item: dict) -> dict:
    """Return the absolute unit price floor, not necessarily a feasible discount."""
    prefix = f"SKU {item['sku']} · сценарий, не гарантия. "
    missing = []
    for key, label in _FIELDS.items():
        value = item.get(key)
        if (type(value) is not int or value < 0 or (key == "extra" and not value)
                or (key == "fee_bps" and value > 9999)):
            missing.append(label)
    if missing:
        return dict(floor=None, discount=None, line=prefix + "Уточните " + ", ".join(missing) + ".")

    qty, price, rate = item["extra"], item["price"], item["fee_bps"]
    costs = item["cost"] + item["variable"]

    def profit(unit_price):
        commission = (unit_price * rate + 5000) // 10000
        return (unit_price - commission - costs) * qty

    later = profit(price) - item["storage"]
    # One kopeck more for the whole lot, not one kopeck per unit.
    target = max(0, later + 1)
    # Net unit proceeds are monotone with plateaus at commission rounding steps.
    low, high = 0, max(1, price)
    while profit(high) < target:
        high *= 2
    while low < high:
        mid = (low + high) // 2
        if profit(mid) >= target:
            high = mid
        else:
            low = mid + 1

    discount = price - low if low <= price else None
    line = prefix + f"Минимум {_rub(low)}/шт.; "
    if discount is None:
        line += "даже обычная цена ниже порога, скидка невозможна."
    else:
        line += f"максимальная скидка {_rub(discount)}/шт."
    offer = item.get("offer")
    if type(offer) is not int or offer < 0:
        line += " Укажите цену распродажи за штуку для сравнения."
    else:
        now = profit(offer)
        line += (f" За {qty} шт. сейчас по {_rub(offer)}/шт.: {_rub(now)}, "
                 f"после хранения: {_rub(later)}. ")
        if now < 0:
            line += "Распродажа убыточна."
        elif now <= later:
            line += "Распродажа не выгоднее хранения."
        elif offer >= price:
            line += f"Преимущество {_rub(now - later)}, но это не скидка."
        else:
            line += f"Распродажа выгоднее на {_rub(now - later)}."
    return dict(floor=low, discount=discount, line=line)

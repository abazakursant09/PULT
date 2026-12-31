"""Compare equal volumes in kopecks, without predicting sell-through."""


def _rub(value: int) -> str:
    whole, fraction = divmod(abs(value), 100)
    return f"{'−' if value < 0 else ''}{whole},{fraction:02d} ₽"


def assess(item: dict) -> dict:
    """Positive delta favours selling now; storage covers the whole lot."""
    sku = item.get("sku")
    if not isinstance(sku, str) or not sku.strip():
        return dict(delta=None, line="Укажите SKU для сравнения.")
    fields = {
        "extra": "объём распродажи в штуках",
        "cost": "себестоимость единицы",
        "price": "обычную цену",
        "offer": "цену распродажи",
        "fee_bps": "комиссию в базисных пунктах (0–9999)",
        "variable": "прочие расходы на единицу",
        "storage": "избегаемое хранение всего объёма",
    }
    invalid = []
    for key, label in fields.items():
        value = item.get(key)
        if (type(value) is not int or value < 0 or (key == "extra" and value == 0)
                or (key == "fee_bps" and value > 9999)):
            invalid.append(label)
    prefix = f"SKU {sku.strip()}"
    if invalid:
        return dict(delta=None, line=f"{prefix}: проверьте " + ", ".join(invalid) + ".")

    qty = item["extra"]

    def result(price):
        fee = (price * item["fee_bps"] + 5000) // 10000
        return qty * (price - fee - item["cost"] - item["variable"])

    now = result(item["offer"])
    later = result(item["price"]) - item["storage"]
    delta = now - later
    if delta == 0:
        comparison = "Разницы нет."
    else:
        when = "сейчас" if delta > 0 else "позже"
        comparison = f"Результат {when} выше на {_rub(abs(delta))}."
    if max(now, later) < 0:
        comparison += " Оба варианта убыточны."
    return dict(delta=delta, line=(
        f"{prefix} · {qty} шт. · сейчас по {_rub(item['offer'])}: {_rub(now)}; "
        f"позже по {_rub(item['price'])} с хранением {_rub(item['storage'])}: {_rub(later)}. "
        f"{comparison} Сценарий при продаже всего объёма на равных условиях, не гарантия."
    ))

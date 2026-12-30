"""Compare two periods for one store and SKU, in integer kopecks."""


def _validate(period):
    if not isinstance(period, dict):
        raise ValueError("Ожидаются данные периода.")
    for key in ("sold", "returned", "cost", "profit"):
        value = period.get(key)
        if value is not None and (type(value) is not int or (key != "profit" and value < 0)):
            raise ValueError(f"Некорректное значение: {key}")


def effect(before: dict, after: dict, expense: int | None) -> dict:
    """Scale baseline freight to later sales; profit already includes returns."""
    _validate(before)
    _validate(after)
    if expense is not None and (type(expense) is not int or expense < 0):
        raise ValueError("Некорректные затраты на изменение.")

    net = delta = None
    notes = []
    sold0, sold1 = before.get("sold"), after.get("sold")
    cost0, cost1 = before.get("cost"), after.get("cost")
    if expense is None:
        notes.append("Неизвестны затраты на изменение.")
    else:
        if sold0 and sold1 and cost0 is not None and cost1 is not None:
            net = cost0 * sold1 // sold0 - cost1 - expense
            notes.append("Обратная доставка сопоставлена при объёме продаж второго периода.")
        else:
            notes.append("Нужны положительные продажи и расходы на обратную доставку за оба периода.")
        if before.get("profit") is not None and after.get("profit") is not None:
            delta = after["profit"] - before["profit"] - expense
            notes.append("Разница прибыли учитывает затраты на изменение.")
        else:
            notes.append("Прибыль известна не за оба периода.")
    notes.append("Сравнение периодов не доказывает причинную связь.")
    return {"net": net, "delta": delta, "note": " ".join(notes)}

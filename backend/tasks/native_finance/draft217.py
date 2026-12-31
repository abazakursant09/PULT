"""Build an unsent discrepancy inquiry from documented quantities and costs."""


def _text(value):
    return isinstance(value, str) and bool(value.strip()) and value.isprintable()


def _units(value):
    return type(value) is int and value >= 0


def _rub(kopecks):
    return f"{kopecks // 100},{kopecks % 100:02d} руб."


def draft(case) -> str | None:
    if not isinstance(case, dict) or case.get("market") not in ("wildberries", "ozon", "yandex"):
        return None
    if not all(_text(case.get(key)) for key in ("store", "sku", "batch")):
        return None
    refs = case.get("refs")
    if not isinstance(refs, list) or not refs or not all(map(_text, refs)):
        return None
    if not all(_units(case.get(key)) for key in ("packed", "received", "restored", "paid")):
        return None
    remaining = case["packed"] - case["received"] - case["restored"]
    if remaining <= 0 or "outstanding" not in case:
        return None
    cost = case["outstanding"]
    if cost is not None and (not _units(cost) or cost == 0):
        return None

    lines = [
        "Просим проверить расхождение при приёмке товара.",
        f"Площадка: {case['market']}. Магазин: {case['store']}. "
        f"Артикул (SKU): {case['sku']}. Партия: {case['batch']}.",
        f"Упаковано: {case['packed']} шт. Принято: {case['received']} шт. "
        f"Восстановлено: {case['restored']} шт. Осталось расхождение: {remaining} шт.",
        f"Выплачено за вычетом удержаний: {_rub(case['paid'])}",
        "Подтверждающие материалы: " + "; ".join(refs),
    ]
    if cost is not None:
        lines.append(f"Оценка непокрытой себестоимости: {_rub(cost)}")
    lines.append("Просим сверить данные с документами и сообщить результат проверки.")
    return "\n".join(lines)

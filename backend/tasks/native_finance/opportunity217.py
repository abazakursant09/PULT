def opportunity(remaining=None, unit_margin=None, demand_gap=None):
    """Estimate potential margin in kopecks, not realized sales."""
    if any(type(value) is not int for value in (remaining, unit_margin, demand_gap)):
        return dict(units=None, potential=None,
                    reason="Укажите целыми числами остаток, маржу в копейках и неудовлетворённый спрос.")
    if remaining < 0 or demand_gap < 0:
        return dict(units=None, potential=None,
                    reason="Остаток и неудовлетворённый спрос не могут быть отрицательными.")

    units = min(remaining, demand_gap)
    if remaining == 0:
        reason = "Нет остатка."
    elif demand_gap == 0:
        reason = "Нет неудовлетворённого спроса."
    elif unit_margin <= 0:
        reason = "Маржа на единицу не положительна."
    else:
        reason = "Оценка по остатку и неудовлетворённому спросу, не гарантия продаж."
    return dict(units=units, potential=units * max(0, unit_margin), reason=reason)

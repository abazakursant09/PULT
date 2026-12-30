def claim(loss, eligible, received) -> dict:
    """Loss already excludes platform credits, but not supplier payments."""
    values = (loss, eligible, received)
    if any(value is None for value in values):
        return dict(amount=None, note="Не хватает данных об убытке, сумме по договору или выплатах поставщика.")
    if any(type(value) is not int or value < 0 for value in values):
        return dict(amount=None, note="Укажите суммы целыми неотрицательными числами в копейках.")

    covered = min(loss, eligible)
    if received > covered:
        return dict(amount=0, note="Выплаты превышают расчётный предел. Сверьте расчёты с поставщиком.")
    if received == covered:
        return dict(amount=0, note="Остатка к предъявлению поставщику нет.")
    return dict(amount=covered - received,
                note="Из меньшей суммы — убытка или подтверждённой суммы по договору — вычтены выплаты поставщика.")

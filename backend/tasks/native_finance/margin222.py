"""Verified contribution and complete return costs, in integer kopecks."""


def margin(before, cost) -> dict:
    """The caller must exclude return costs from before and supply them once."""
    if type(before) is not int:
        return dict(after=None, turned=False, note="Не подтверждён вклад до расходов на возврат.")
    if type(cost) is not int or cost < 0:
        return dict(after=None, turned=False, note="Не подтверждены полные расходы на возврат.")

    after = before - cost
    turned = before > 0 > after
    if turned:
        note = "Расходы на возврат перевели положительный вклад в минус."
    elif after == 0:
        note = "После расходов на возврат вклад равен нулю."
    elif after < 0:
        note = "Вклад не был положительным и до расходов на возврат."
    else:
        note = "После расходов на возврат вклад остаётся положительным."
    return dict(after=after, turned=turned, note=note)

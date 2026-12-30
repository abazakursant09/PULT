"""Prioritize known open balances without estimating missing amounts."""

_ACTIONS = {
    "open": "Запросить выплату остатка.",
    "review": "Сверить начисления и выплаты по заказу.",
    "hold": "Собрать недостающие подтверждения по заказу.",
    "closed": "Действий не требуется.",
}


def _priority(item):
    if item["status"] == "open" and item["outstanding"] is not None:
        return 0, -item["outstanding"]
    if item["status"] == "closed":
        return 2, 0
    return 1, 0


def rank(items) -> list:
    result = []
    for item in items:
        status = item["status"]
        action = _ACTIONS[status]
        if status == "open" and item["outstanding"] is None:
            action = "Уточнить сумму остатка по заказу."
        result.append({**item, "action": action})
    return sorted(result, key=_priority)

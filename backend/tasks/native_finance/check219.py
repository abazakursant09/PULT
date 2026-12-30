def _hold(reason, missing=None, paid=None):
    return dict(status="hold", missing=missing, paid=paid, outstanding=None, reason=reason)


def check(qty, unit_cost, events):
    """Reconcile verified restocks and net payments for one return."""
    if qty is not None and (type(qty) is not int or qty <= 0):
        return _hold("Некорректное количество")
    if unit_cost is not None and (type(unit_cost) is not int or unit_cost <= 0):
        return _hold("Некорректная себестоимость")
    if not isinstance(events, list):
        return _hold("Некорректный список операций")

    seen = {}
    payments = {}
    reversals = {}
    restored = 0
    for event in events:
        if not isinstance(event, dict):
            return _hold("Некорректная операция")
        key, kind, amount = event.get("id"), event.get("kind"), event.get("amount")
        if any(type(v) is not str or not v or v.strip() != v for v in (key, event.get("ref"))):
            return _hold("Некорректный идентификатор или ссылка")
        if type(amount) is not int or amount <= 0:
            return _hold("Некорректный размер операции")
        if kind not in ("restock", "payment", "reversal"):
            return _hold("Неизвестный тип операции")
        parent = event.get("parent")
        if kind == "reversal" and (type(parent) is not str or not parent.strip()):
            return _hold("Не указана исходная выплата")
        if kind != "reversal" and parent is not None:
            return _hold("Лишняя ссылка на выплату")
        if key in seen:
            if seen[key] != event:
                return _hold("Конфликт операций с одним идентификатором")
            continue
        seen[key] = event
        if kind == "restock":
            restored += amount
        elif kind == "payment":
            payments[key] = amount
        else:
            reversals[parent] = reversals.get(parent, 0) + amount

    for parent, amount in reversals.items():
        if parent not in payments:
            return _hold("Исходная выплата не найдена")
        if amount > payments[parent]:
            return _hold("Сторно превышает исходную выплату")
    paid = sum(payments.values()) - sum(reversals.values())
    if qty is None:
        return _hold("Неизвестно количество", paid=paid)
    if restored > qty:
        return _hold("Оприходовано больше, чем возвращено", paid=paid)
    missing = qty - restored
    if missing and unit_cost is None:
        return _hold("Неизвестна себестоимость", missing, paid)
    cost = missing * unit_cost if missing else 0
    if paid > cost:
        return _hold("Выплата превышает стоимость недостачи", missing, paid)
    outstanding = cost - paid
    return dict(status="open" if outstanding else "closed", missing=missing,
                paid=paid, outstanding=outstanding,
                reason="Есть непокрытая недостача" if outstanding else "Недостачи нет или она возмещена")

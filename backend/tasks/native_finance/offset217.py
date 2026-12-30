def _text(value):
    return type(value) is str and bool(value) and value.strip() == value


def _hold(reason, restored=0, paid=0):
    return dict(status="hold", restored=restored, paid=paid,
                outstanding=None, reason=reason)


def offset(missing, unit_cost, events):
    """Reconcile approved events for one shortage, independent of input order."""
    if type(missing) is not int or missing < 0 or not isinstance(events, list):
        return _hold("Некорректные данные о недостаче")
    if unit_cost is not None and (type(unit_cost) is not int or unit_cost < 0):
        return _hold("Некорректная себестоимость")

    seen = {}
    payments = {}
    reversals = {}
    restored = 0
    for event in events:
        if not isinstance(event, dict):
            return _hold("Некорректное событие")
        key, kind, amount = event.get("id"), event.get("kind"), event.get("amount")
        if not _text(key) or not _text(event.get("ref")):
            return _hold("Нет идентификатора или ссылки")
        if kind not in ("payment", "return", "reversal") or type(amount) is not int or amount <= 0:
            return _hold("Некорректный тип или размер операции")
        if kind == "reversal" and not _text(event.get("parent")):
            return _hold("Не указана исходная выплата")
        if key in seen:
            if seen[key] != event:
                return _hold("Противоречивые данные события")
            continue
        seen[key] = event
        if kind == "return":
            restored += amount
        elif kind == "payment":
            payments[key] = amount
        else:
            parent = event["parent"]
            reversals[parent] = reversals.get(parent, 0) + amount

    if restored > missing:
        return _hold("Возврат превышает недостачу")
    for parent, amount in reversals.items():
        if parent not in payments:
            return _hold("Исходная выплата не найдена")
        if amount > payments[parent]:
            return _hold("Сторно превышает исходную выплату")

    paid = sum(payments.values()) - sum(reversals.values())
    if unit_cost is None:
        return _hold("Неизвестна себестоимость", restored, paid)
    remaining = (missing - restored) * unit_cost
    if paid > remaining:
        return _hold("Выплата превышает стоимость остатка недостачи", restored, paid)
    return dict(status="ok", restored=restored, paid=paid,
                outstanding=remaining - paid, reason="Расчёт выполнен")

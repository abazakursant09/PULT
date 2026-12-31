def _hold(reason, loss=None, paid=None):
    return dict(status="hold", loss=loss, paid=paid, outstanding=None, reason=reason)


def _identifier(value):
    return type(value) is str and bool(value) and value.strip() == value


def net(group: list[dict]) -> dict:
    """Reconcile one resolved case, counting identical event replays once."""
    if not isinstance(group, list):
        return _hold("Некорректный список операций")
    seen = {}
    payments = {}
    reversals = {}
    loss = None
    for row in group:
        if not isinstance(row, dict):
            return _hold("Некорректная операция")
        key, kind = row.get("id"), row.get("kind")
        amount, parent = row.get("amount"), row.get("parent")
        if not _identifier(key) or kind not in ("loss", "payment", "reversal"):
            return _hold("Некорректный идентификатор или тип операции")
        if type(amount) is not int or amount <= 0:
            return _hold("Сумма должна быть целым числом копеек больше нуля")
        if kind == "reversal":
            if not _identifier(parent):
                return _hold("Не указана исходная выплата")
        elif parent is not None:
            return _hold("Ссылка на выплату допустима только для сторно")
        if key in seen:
            if seen[key] != row:
                return _hold("Конфликт операций с одним идентификатором")
            continue
        seen[key] = row
        if kind == "loss":
            if loss is not None:
                return _hold("Указано несколько убытков")
            loss = amount
        elif kind == "payment":
            payments[key] = amount
        else:
            reversals[parent] = reversals.get(parent, 0) + amount

    if loss is None:
        return _hold("Не указан убыток")
    for parent, amount in reversals.items():
        if parent not in payments:
            return _hold("Исходная выплата не найдена")
        if amount > payments[parent]:
            return _hold("Сторно превышает исходную выплату")

    paid = sum(payments.values()) - sum(reversals.values())
    if paid > loss:
        return _hold("Возмещение превышает убыток", loss, paid)
    outstanding = loss - paid
    return dict(status="open" if outstanding else "closed", loss=loss, paid=paid,
                outstanding=outstanding,
                reason="Остаток не возмещён" if outstanding else "Убыток возмещён полностью")

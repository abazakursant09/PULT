from datetime import date


_PRIORITY = {"hold": 0, "open": 1, "review": 2, "closed": 3}


def _key(row):
    due = row.get("due")
    try:
        if not isinstance(due, str) or date.fromisoformat(due).isoformat() != due:
            due = None
    except ValueError:
        due = None
    amount = row.get("outstanding")
    known = type(amount) is int and amount >= 0
    return (_PRIORITY.get(row.get("status"), 4), due is None, due or "",
            not known, -amount if known else 0)


def _first_check(row):
    status = row.get("status")
    if status == "closed":
        return "Сохраните подтверждения поступления и выплат вместе со строкой возврата."
    reason = str(row.get("reason") or "").lower()
    if status == "hold":
        if "повтор" in reason or "конфликт" in reason:
            return "Сверьте номера операций и строки отчёта, исключите дубли возврата."
        if "себестоим" in reason:
            return "Найдите закупочную накладную и подтвердите себестоимость единицы товара."
        if "сторно" in reason or "выплат" in reason:
            return "Сопоставьте выплату и сторно по номеру исходной операции в реестре выплат."
        if "количеств" in reason or "оприходовано" in reason:
            return "Сверьте количество в документе возврата и акте приёмки склада."
    if not row.get("order") or not row.get("sku"):
        return "Найдите номер заказа и артикул в исходной строке отчёта о возвратах."
    if status == "open":
        return "Сверьте непокрытый остаток с последними выплатами и сторно по заказу."
    if not row.get("refs"):
        return "Найдите акт складской приёмки по заказу и сверьте количество по артикулу."
    return "Сопоставьте акт приёмки с реестром компенсаций по заказу и артикулу."


def queue(items: list) -> list:
    """Return annotated copies; retain source order for equally ranked returns."""
    return [dict(row, firstCheck=_first_check(row)) for row in sorted(items, key=_key)]

"""Compare explicit category labels for one store and SKU."""


def complaints(rows: list) -> str:
    """Require two distinct orders with unambiguous linked category pairs."""
    if not isinstance(rows, list):
        return ""
    labels = {}
    linked = {}
    conflicts = set()
    for row in rows:
        if not isinstance(row, dict):
            continue
        order = row.get("order")
        if not isinstance(order, str) or not order.strip():
            continue
        order = order.strip()
        pair = []
        for field in ("cause", "complaint"):
            value = row.get(field)
            label = value.strip() if isinstance(value, str) else ""
            if label and labels.setdefault((order, field), label) != label:
                conflicts.add(order)
            pair.append(label)
        if all(pair):
            linked[order] = pair

    for order in conflicts:
        linked.pop(order, None)
    if len(linked) < 2:
        return ""
    matches = sum(cause == complaint for cause, complaint in linked.values())
    return (f"Заказов со связанной жалобой и указанной причиной возврата: {len(linked)}. "
            f"Причина совпала с категорией жалобы в {matches} из {len(linked)} заказов. "
            f"Несовпадений: {len(linked) - matches}.")

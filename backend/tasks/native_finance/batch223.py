"""Repeated explicit defect reports within one store and SKU."""
from collections import defaultdict


def batch(rows: list) -> str:
    orders = defaultdict(set)
    for row in rows:
        if not isinstance(row, dict):
            continue
        lot, order, defect = (row.get(field) for field in ("batch", "order", "defect"))
        if not all(isinstance(v, str) and v.strip() for v in (lot, order, defect)):
            continue
        orders[lot.strip(), defect.strip()].add(order.strip())

    messages = []
    for (lot, defect), distinct in sorted(orders.items()):
        if len(distinct) >= 2:
            messages.append(
                f"Партия {lot}: дефект «{defect}» указан в нескольких заказах "
                f"({len(distinct)}). Проверьте партию."
            )
    return " ".join(messages)

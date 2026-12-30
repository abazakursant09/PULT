"""One store. Coverage horizon starts today; lead is inside it, not extra demand."""
from fractions import Fraction

from .expense_audit import rub


def _valid(value, minimum=0):
    return type(value) is int and value >= minimum


def assess(items: list[dict], budget: int | None = None) -> list[str]:
    if not items:
        return []
    if budget is not None and not _valid(budget):
        return ["Проверьте общий бюджет: нужна неотрицательная сумма в копейках."]
    market = items[0].get("market")
    seen = set()
    queue, notes = [], []
    for item in items:
        sku = item.get("sku")
        if (market not in ("wildberries", "ozon", "yandex") or item.get("market") != market
                or not isinstance(sku, str) or not sku.strip() or sku.strip() in seen):
            return ["Сверьте площадку и повторы SKU: нужен один магазин и одна строка на товар."]
        sku = sku.strip()
        seen.add(sku)
        stock, incoming, lead, cost, sold, days, horizon = (
            item.get(k) for k in ("stock", "incoming", "lead", "cost", "sold", "days", "horizon")
        )
        missing = [label for value, minimum, label in (
            (stock, 0, "свободный запас"), (incoming, 0, "товар в пути"),
            (lead, 0, "срок поставки"), (cost, 1, "закупочная цена"),
            (sold, 0, "продажи"), (days, 1, "дни продаж"), (horizon, 1, "горизонт"),
        ) if not _valid(value, minimum)]
        if missing:
            notes.append(f"SKU {sku}: уточните " + ", ".join(missing) + ".")
            continue
        if not sold:
            notes.append(f"SKU {sku}: продаж нет, темп для закупки не подтверждён.")
            continue
        available = stock + incoming
        gap = (sold * horizon + days - 1) // days - available
        if gap <= 0:
            notes.append(f"SKU {sku}: запас с учётом пути покрывает цель {horizon} дн. по количеству.")
            continue
        if lead >= horizon:
            notes.append(f"SKU {sku}: поставка не успеет в горизонт {horizon} дн. Сверьте срок.")
            continue
        # Do not purchase for demand missed before the earliest arrival.
        need = min(gap, (sold * (horizon - lead) + days - 1) // days)
        slack = Fraction(available * days, sold) - lead
        queue.append((slack, sku, need, cost, horizon))

    if budget is None:
        return ["Укажите общий бюджет закупки. Без лимита — только потребность."] + [
            f"SKU {sku}: до {need} шт. на {horizon} дн. · {rub(need * cost)}."
            for _, sku, need, cost, horizon in sorted(queue)
        ] + sorted(notes)

    # Unlike supply_review.allocate, margin, packing and dispatch terms are
    # unavailable. Rank by time left to reorder, not by assumed profitability.
    cash = budget
    plan = []
    for slack, sku, need, cost, horizon in sorted(queue):
        qty = min(need, cash // cost)
        cash -= qty * cost
        line = f"SKU {sku} · цель {horizon} дн.: {qty} из {need} шт. · {rub(qty * cost)}."
        if qty < need:
            line += f" Вне бюджета: {need - qty} шт."
        if slack < 0:
            line += " Риск дефицита до поставки."
        plan.append(line)
    if not plan:
        return sorted(notes)
    return [
        f"Закупка по срочности: {rub(budget - cash)} из {rub(budget)}, остаток {rub(cash)}.",
        "При прежнем темпе, горизонт от сегодня. Сверьте даты поступлений, кратность и доставку.",
        *plan, *sorted(notes),
    ]

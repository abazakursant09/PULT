"""Inventory valuation for one snapshot. All arithmetic is in integer kopecks."""
from decimal import Decimal, localcontext

from .financial_rules import money


def _rub(cents):
    with localcontext() as ctx:
        ctx.prec = max(ctx.prec, len(str(cents)) + 2)
        return money(Decimal(cents).scaleb(-2))


def _known(value):
    return type(value) is int and value >= 0


def assess(items):
    if not items:
        return ["Для оценки запасов загрузите остатки по SKU за одну дату."]
    markets = {r.get("market") for r in items}
    if len(markets) != 1 or not markets <= {"wildberries", "ozon", "yandex"}:
        return ["Для оценки запасов выберите одну площадку и магазин."]
    seen, ranked, gaps = set(), [], []
    for row in items:
        sku = row.get("sku")
        if not isinstance(sku, str) or not sku.strip() or sku.strip() in seen:
            return ["Сверьте SKU: нужна одна строка на товар без пропусков и повторов."]
        sku = sku.strip()
        seen.add(sku)
        balance, stock, cost = (row.get(k) for k in ("balance", "stock", "cost"))
        if not _known(balance):
            gaps.append(f"SKU {sku}: нужен остаток по отчёту, не только доступное количество.")
            continue
        if stock is not None and (not _known(stock) or stock > balance):
            gaps.append(f"SKU {sku}: сверьте доступное количество с остатком по отчёту.")
            continue
        if balance and not _known(cost):
            gaps.append(f"SKU {sku}: уточните себестоимость за единицу SKU для {balance} шт.")
            continue
        # A confirmed empty balance has zero carrying value, independent of price.
        amount = balance * cost if balance else 0
        detail = f"SKU {sku}: {_rub(amount)} за {balance} шт."
        if balance:
            detail += f" по {_rub(cost)}"
            if stock is not None:
                detail += f"; из них доступно {stock} шт. на {_rub(stock * cost)}"
        ranked.append((amount, sku, detail))
    ranked.sort(key=lambda x: (-x[0], x[1]))
    lines = []
    if ranked:
        label = "Частичная оценка" if gaps else "Стоимость запасов"
        total = sum(amount for amount, _, _ in ranked)
        lines.append(f"{label} по себестоимости: {_rub(total)} · SKU {len(ranked)} из {len(items)}. "
                     "Это не убыток и не свободные деньги. Поставки в пути не прибавлены.")
        if ranked[0][0]:
            lines.append(f"Сначала сверьте остаток и себестоимость SKU {ranked[0][1]}: "
                         "наибольшая стоимость среди оценённых товаров.")
        lines.extend(detail for _, _, detail in ranked)
    return lines + sorted(gaps)

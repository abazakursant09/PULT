"""Stock cover for one store, one sales window and comparable SKU units."""

from collections import defaultdict
from datetime import date


def _count(value):
    return type(value) is int and value >= 0


def _assess_sku(sku, rows):
    stock = {}
    rates = set()
    dates = set()
    for row in rows:
        day = row["date"]
        try:
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError
        except (TypeError, ValueError):
            return f"SKU {sku}: проверьте дату остатка · {row['ref']}."
        dates.add(day)
        warehouse = row["warehouse"].strip()
        available = row["available"]
        if not warehouse or not _count(available):
            return f"SKU {sku}: проверьте склад и доступный остаток · {row['ref']}."
        if warehouse in stock and stock[warehouse] != available:
            return f"SKU {sku}: сверить остатки склада «{warehouse}» — значения расходятся."
        stock[warehouse] = available

        # The same store-wide observation may be attached to many warehouses.
        sold, days = row.get("sold"), row.get("days")
        if sold is None and days is None:
            continue
        if not (_count(sold) and _count(days)):
            rates.add(None)
        else:
            rates.add((sold, days))

    if len(dates) != 1:
        return f"SKU {sku}: нужны остатки всех складов на одну дату."
    total = sum(stock.values())  # available is already net; incoming is not on hand.
    prefix = f"SKU {sku} · {rows[0]['date']} · доступно по указанным складам: {total} ед."
    empty = sorted(name for name, count in stock.items() if not count)
    if empty:
        prefix += " Нулевой остаток: " + ", ".join(empty) + "."
    if None in rates or not rates:
        return prefix + " Для срока нужны продажи магазина и дни наличия SKU за один период."
    if len(rates) != 1:
        return prefix + " Сверьте продажи и дни наличия: по складам переданы разные итоги магазина."
    sold, days = rates.pop()
    if not sold or not days:
        return prefix + " Нет подтверждённого положительного темпа продаж; срок не рассчитан."
    prefix += f" Темп по магазину: {sold} ед. за {days} календарных дней. Дни наличия не подтверждены."
    if not total:
        return prefix + " Запас исчерпан. Проверьте сроки ближайшего поступления."
    full_days = total * days // sold
    cover = f"{full_days} полных дн." if full_days else "менее суток"
    return prefix + f" Сценарий: при том же темпе запас покроет {cover} без поступлений. Это не дата дефицита."


def assess(rows: list[dict]) -> list[str]:
    """One line per SKU; never infer warehouse demand or monetary losses."""
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["sku"]].append(row)
    return [_assess_sku(sku, grouped[sku]) for sku in sorted(grouped)]

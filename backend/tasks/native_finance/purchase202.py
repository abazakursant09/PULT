"""One store at a time. Available is already free stock, not physical stock."""
from collections import defaultdict
from datetime import date


def _count(value):
    return type(value) is int and value >= 0


def _text(value):
    return isinstance(value, str) and bool(value.strip())


def _snapshot(rows):
    # A warehouse is not a sales cohort. Repeated store totals are evidence
    # for a single rate, never quantities to add across locations.
    stocks = {}
    refs = defaultdict(set)
    sales, days = set(), set()
    for row in rows:
        warehouse = row["warehouse"].strip()
        values = row["available"], row.get("reserved"), row.get("incoming")
        if not _count(values[0]) or any(v is not None and not _count(v) for v in values[1:]):
            raise ValueError
        if stocks.setdefault(warehouse, values) != values:
            raise ValueError
        refs[warehouse].add(row["ref"].strip())
        for key, target in (("sold", sales), ("days", days)):
            value = row.get(key)
            if value is not None:
                if not _count(value) or (key == "days" and not value):
                    raise ValueError
                target.add(value)
    return stocks, refs, sales, days


def _show(value):
    return "нет данных" if value is None else str(value)


def _summary(sku, rows):
    dates = {date.fromisoformat(r["date"]) for r in rows}
    latest = max(dates).isoformat()
    current = [r for r in rows if r["date"] == latest]
    if not current:
        raise ValueError
    stocks, refs, sales, days = _snapshot(current)
    if any(r["warehouse"].strip() not in stocks for r in rows):
        return [f"SKU {sku}: разные даты остатков. Обновите все склады на {latest}; срезы не суммируем."]

    total = sum(v[0] for v in stocks.values())
    notes = [f"SKU {sku} · {latest} · доступно на указанных складах: {total} шт."]
    if len(sales) > 1 or len(days) > 1:
        notes.append("Расходятся продажи или длительность периода. Сверьте один период по магазину.")
    elif sales and days and any(r.get("sold") is not None and r.get("days") is not None for r in current):
        sold, length = next(iter(sales)), next(iter(days))
        notes.append(f"Продажи SKU по магазину: {sold} шт. за {length} дн.")
        if sold:
            notes.append(f"При прежнем темпе запас покрывает {total * length // sold} полных дн. "
                         "без поступлений, если учтены все склады. Дни наличия не подтверждены.")
        else:
            notes.append("При нулевых продажах срок покрытия не определён.")
    else:
        notes.append("Для оценки покрытия нужны продажи SKU и длительность одного периода по магазину.")
    if not total:
        notes.append("Сначала проверьте дату ближайшего поступления и активные резервы.")
    else:
        notes.append("Перед закупкой сверьте сроки поступлений и спрос на каждом складе.")
    for warehouse in sorted(stocks):
        available, reserved, incoming = stocks[warehouse]
        source = "; ".join(sorted(refs[warehouse]))
        notes.append(f"{warehouse}: доступно {available}, резерв {_show(reserved)}, "
                     f"в пути {_show(incoming)} ({source}).")
    return [" ".join(notes)]


def assess(rows: list[dict]) -> list[str]:
    """Describe the latest comparable stock snapshot for each SKU."""
    if not rows:
        return []
    groups = defaultdict(list)
    for row in rows:
        if not isinstance(row, dict) or not _text(row.get("sku")):
            return ["Проверьте SKU во всех строках остатков: есть товар без кода."]
        groups[row["sku"].strip()].append(row)

    lines = []
    for sku, group in sorted(groups.items()):
        if not all(_text(r.get(key)) for r in group for key in ("warehouse", "date", "ref")):
            lines.append(f"SKU {sku}: укажите склад, дату среза и источник строки остатков.")
            continue
        try:
            lines.extend(_summary(sku, group))
        except ValueError:
            lines.append(f"SKU {sku}: сверьте дату, количества и повторы строк одного склада.")
    lines.append("Резерв показан отдельно, товар в пути не прибавлен. "
                 "Без сроков и спроса по складам объём закупки и распределение не рассчитываем. "
                 "Для оценки прошлой поставки свяжите партию с продажами, возвратами и затратами.")
    return lines

"""Unit turnover from complete daily snapshots, not projected stock cover."""
from datetime import date

_LABEL = {"wildberries": "WB · отчётный остаток (не свободный)",
          "ozon": "Ozon · только доступный запас",
          "yandex": "ЯМ · только доступный запас"}


def _day(value):
    if isinstance(value, str):
        try:
            parsed = date.fromisoformat(value)
            if parsed.isoformat() == value:
                return parsed
        except ValueError:
            pass
    return None


def _ratio(n, d):
    hundredths = (200 * n + d) // (2 * d)
    return f"{hundredths // 100},{hundredths % 100:02d}"


def assess(rows: list[dict]) -> list[str]:
    if not rows:
        return ["Добавьте SKU, ежедневные остатки всех складов и продажи за тот же период."]
    first = rows[0]
    sku, market = first.get("sku"), first.get("market")
    if not isinstance(sku, str) or not sku.strip() or any(r.get("sku") != sku for r in rows):
        return ["Выберите один SKU для расчёта оборачиваемости."]
    if market not in _LABEL or any(r.get("market") != market for r in rows):
        return [f"SKU {sku}: укажите одну площадку для всего периода."]
    prefix = f"SKU {sku} · {_LABEL[market]}."
    start, end = _day(first.get("start")), _day(first.get("end"))
    if not start or not end or start > end:
        return [f"{prefix} Укажите начало и конец периода."]
    length = (end - start).days + 1
    daily = {}
    sold = first.get("sold")
    for row in rows:
        if row.get("start") != first["start"] or row.get("end") != first["end"]:
            return [f"{prefix} Сверьте границы периода у всех складов."]
        day = _day(row.get("date"))
        if not day or not start <= day <= end:
            return [f"{prefix} Уточните даты остатков: нужны даты с {start} по {end}."]
        name = row.get("warehouse")
        if not isinstance(name, str) or not name.strip():
            return [f"{prefix} Укажите склад на {day}."]
        key = " ".join(name.casefold().split())
        values = daily.setdefault(day, {})
        if key in values:
            return [f"{prefix} Повтор склада «{name}» на {day}: оставьте один подтверждённый остаток."]
        units = row.get("available")
        if type(units) is not int or units < 0:
            return [f"{prefix} Уточните остаток в штуках: {name}, {day}."]
        values[key] = units

    if len(daily) != length:
        day = start
        for observed in sorted(daily):
            if observed != day:
                break
            day = date.fromordinal(day.toordinal() + 1)
        return [f"{prefix} Добавьте остатки на {day}: есть {len(daily)} из {length} дней."]
    warehouses = set().union(*daily.values())
    for day, snapshot in sorted(daily.items()):
        if len(snapshot) != len(warehouses):
            absent = min(warehouses.difference(snapshot))
            return [f"{prefix} Добавьте остаток склада «{absent}» на {day} или уточните состав складов."]

    total = sum(sum(snapshot.values()) for snapshot in daily.values())
    summary = f"{prefix} За {start} — {end} средний запас: {_ratio(total, length)} шт."
    if any(type(r.get("days")) is not int or r["days"] != length for r in rows):
        return [summary, f"Сверьте число календарных дней продаж по магазину: нужно {length}."]
    if any(type(r.get("sold")) is not int or r["sold"] < 0 or r["sold"] != sold for r in rows):
        return [summary, "Укажите единое количество проданных единиц SKU по магазину за весь период."]
    if not total:
        return [summary, "Средний запас нулевой. Проверьте ежедневные остатки: обороты не определены."]
    if not sold:
        return [summary, "Оборотов за период: 0,00. Без продаж длительность оборота не определена."]
    return [summary, f"Оборотов за период: {_ratio(sold * length, total)}. "
                     f"Один оборот: {_ratio(total, sold)} дн."]

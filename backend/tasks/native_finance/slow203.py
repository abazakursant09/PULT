"""Descriptive stock history for one store and SKU; no lot-age inference."""
from datetime import date


def _day(value):
    day = date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError
    return day


def _count(value):
    return type(value) is int and value >= 0


def _sales_note(rows, first, last, totals):
    # Repeated store-wide observations, not flows by date or warehouse.
    observations = {(r.get("start"), r.get("end"), r.get("sold"), r.get("days")) for r in rows}
    if len(observations) != 1:
        return "Сверьте единый период и продажи магазина: данные расходятся."
    start, end, sold, days = observations.pop()
    if sold is None:
        return "Нет данных о продажах. Проверьте отчёт за период: пропуск не означает ноль."
    if not all(_count(r.get("sold")) and _count(r.get("days")) for r in rows):
        return "Проверьте продажи и длительность периода магазина."
    try:
        begin, finish = _day(start), _day(end)
    except (TypeError, ValueError):
        return "Уточните даты периода продаж для сравнения с остатками."
    if days != (finish - begin).days + 1 or not begin <= first < last <= finish:
        return "Сверьте границы периода продаж и даты снимков: вывод о залеживании отложен."
    window = f"{start} — {end}"
    if sold:
        if totals[-1] >= totals[0] and totals[-1] > 0:
            return f"За {window} были продажи. Сверьте пополнения: остаток не снизился."
        return f"За {window} были продажи. Изменение остатка не равно числу продаж."
    if min(totals) > 0 and totals[-1] >= totals[0]:
        return (f"За {window} продаж нет, запас есть на всех снимках. "
                "Проверьте риск залеживания по датам приёмки: возраст партии неизвестен.")
    return f"За {window} продаж нет. Сверьте перемещения и списания по датам снимков."


def assess(rows: list[dict]) -> list[str]:
    if not rows:
        return []
    sku = rows[0]["sku"]
    market = rows[0]["market"]
    if not sku.strip() or market not in ("wildberries", "ozon", "yandex") or any(
        r["sku"] != sku or r["market"] != market for r in rows
    ):
        return [f"SKU {sku}: разделите снимки по площадке и товару."]
    history = {}
    for row in rows:
        try:
            day = _day(row["date"])
        except (TypeError, ValueError):
            return [f"SKU {sku}: проверьте даты снимков остатков."]
        warehouse = " ".join(row["warehouse"].casefold().split())
        qty = row["available"]
        stocks = history.setdefault(day, {})
        if not warehouse or not _count(qty) or stocks.setdefault(warehouse, qty) != qty:
            return [f"SKU {sku}: сверьте остатки и повторы по складу на {day}."]
    if len(history) == 1:
        return [f"SKU {sku}: один снимок. Добавьте остатки на другую дату по тем же складам."]
    dates = sorted(history)
    first, last = dates[0], dates[-1]
    if any(snapshot.keys() != history[first].keys() for snapshot in history.values()):
        return [f"SKU {sku}: состав складов менялся. Сверьте один набор складов на все даты."]
    totals = [sum(history[day].values()) for day in dates]
    label = "остаток по отчёту WB" if market == "wildberries" else "доступный остаток"
    delta = totals[-1] - totals[0]
    change = f"{delta:+d} шт." if delta else "без изменения"
    return [
        f"SKU {sku} · {label}: {first} — {totals[0]} шт. → {last} — {totals[-1]} шт. "
        f"({change}); минимум по снимкам — {min(totals)} шт.",
        f"SKU {sku} · " + _sales_note(rows, first, last, totals),
    ]

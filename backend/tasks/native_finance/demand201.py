"""Seven-day sales baseline from admitted native reports, never an order count."""
from calendar import monthrange
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP

from . import ozon
from .model import identifier, norm, single_header
from .xlsx import ReportError


def _hold(text):
    return dict(status="hold", lines=[text], refs=[])


def _span(period):
    if len(period) == 7:
        start = date.fromisoformat(period + "-01")
        return start, start.replace(day=monthrange(start.year, start.month)[1])
    start, end = period.split("/")
    return date.fromisoformat(start), date.fromisoformat(end)


def _basis(basis):
    start, end = _span(basis["period"])
    rows = {}
    seen = set()
    for item in basis["rows"]:
        sku = item["sku"]
        if not sku or sku in seen:
            raise ValueError
        seen.add(sku)
        units = item.get("retainedUnits")
        refs = item.get("refs")
        if (type(units) is int and units > 0 and not item.get("costBlocked")
                and refs and all(isinstance(s, str) and s.strip() for s in refs)):
            rows[sku] = (units, refs)
    return start, end, rows, len(seen) - len(rows)


def _accruals(books, comparison):
    # direct_pair supplies verified totals. reference388 preserves full months
    # (the comparison's equal-length windows can omit the last day).
    docs = comparison["reference388"]
    if len(docs) != 2 or len(books) != 2:
        raise ValueError
    doc = docs[-1]
    start = date.fromisoformat(doc["month"])
    end = start + timedelta(days=doc["days"] - 1)
    if start.day != 1 or end != start.replace(day=monthrange(start.year, start.month)[1]):
        raise ValueError
    sources = []
    for sheets in books.values():
        sheet, = sheets
        head, cols = single_header(sheet, (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND))
        _, bounds = ozon._coverage(sheet.rows[:head], monthly=False)
        if bounds == (start, end):
            sources.append((sheet, head, cols))
    (sheet, head, cols), = sources
    # Do not silently attribute a service quantity to goods, even with a sale-like label.
    native = dict(sheet.rows[head+1:])
    seen_ids = set()
    links = defaultdict(list)
    totals = defaultdict(int)
    for _, kind, sku, qty, amount, line, *_ in doc["result"]:
        if kind != "Сумма реализации":
            continue
        row = native[line]
        key = identifier(row.get(cols[ozon._ID]))
        if (key in seen_ids or norm(row.get(cols[ozon._GROUP])) != "продажи"
                or type(qty) is not int or qty <= 0 or amount <= 0):
            raise ValueError
        seen_ids.add(key)
        links[sku].append(line)
        totals[sku] += qty
    rows = {}
    direct = comparison["bookedSku"]
    for entry in direct:
        sku = entry["sku"]
        current = entry["pair"][1]
        units = current["qty"]
        if (not entry.get("direct") or not sku or type(units) is not int
                or units <= 0 or units != totals.get(sku) or sku in rows):
            raise ValueError
        if current["refunds"]:
            continue  # money refunded is not a returned quantity
        nums = links[sku]
        refs = f"Начисления Ozon {start:%m.%Y} · стр. " + ", ".join(map(str, nums[:6]))
        rows[sku] = (units, [refs + (" …" if len(nums) > 6 else "")])
    return start, end, rows, len(direct) - len(rows)


def project(market, store, books, preview):
    if not store or not books or market not in {"wildberries", "ozon", "yandex"}:
        return _hold("Подтвердите магазин и период отчёта о продажах.")
    if market == "yandex":
        return _hold("ЯМ: нужны проданные и возвращённые единицы по SKU за период. Платежи и номера заказов не подтверждают количество.")
    hint = ("WB: сверьте недельную сводку и детализацию с колонкой «Количество» по продажам и возвратам."
            if market == "wildberries" else
            "Ozon: нужны сверенные формы реализации или два отчёта начислений с SKU и количеством продаж. Сверьте возвраты в штуках.")
    basis = preview.get("skuBasis") or {}
    try:
        if basis.get("rows"):
            start, end, rows, skipped = _basis(basis)
        elif market == "ozon":
            start, end, rows, skipped = _accruals(books, preview.get("comparison") or {})
        else:
            return _hold(hint)
        if not rows:
            return _hold(hint)
        days = (end - start).days + 1
        if days < 7 or end >= date.today():
            return _hold("Нужен завершённый период продаж не короче семи дней.")
        since, until = end + timedelta(days=1), end + timedelta(days=7)
    except (ReportError, KeyError, TypeError, ValueError, IndexError, OverflowError):
        return _hold(hint)

    lines = [f"Продажи {start} — {end} ({days} дн.). База на {since} — {until}: количество × 7 / {days}."]
    refs = []
    ranked = sorted(rows.items(), key=lambda x: (-x[1][0], x[0]))
    for sku, (qty, sources) in ranked[:7]:
        estimate = (Decimal(qty * 7) / days).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        shown = str(estimate).replace(".", ",") if estimate else "менее 0,01"
        lines.append(f"SKU {sku}: продано {qty} шт. → ориентир {shown} шт. за 7 дней.")
        refs.extend(f"SKU {sku} · {source}" for source in sources[:2])
    if skipped or len(rows) > 7:
        lines.append(f"Показано {min(len(rows), 7)} из {len(rows)} SKU с количеством. Без подтверждения единиц: {skipped}.")
    lines.extend(["Это темп продаж, не весь спрос. Дни без наличия и влияние акций не выделены.",
                  "Сезонность не оценена: нужны сопоставимые периоды разных лет.",
                  f"Сначала сравните доступный остаток SKU {ranked[0][0]} с ориентиром и проверьте дни без товара до закупки."])
    return dict(status="ok", lines=lines, refs=refs)

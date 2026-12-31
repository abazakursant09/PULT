"""Pre-restock check, not a batch attribution.

pilot_capital._history requires evidenced closed batches with invested and
netReceipts. No such link is exposed by the native projections here.
"""
from collections import defaultdict
from datetime import date, timedelta
from fractions import Fraction

from .expense_audit import rub
from .item_bridge import cents
from .owner_profit import booking_field


_NEED = {
    "wildberries": "Сверьте сводку и детализацию WB за одну неделю: SKU, продажи и доставка по Srid.",
    "ozon": "Нужны два отчёта о начислениях Ozon с реализацией, количеством и логистикой по SKU.",
    "yandex": "Сверьте платежи, заказы и стоимость услуг ЯМ по заказу и SKU за один месяц.",
}


def _linked(basis, logistics):
    period = basis.get("period")
    if not period or period != logistics.get("period"):
        return
    goods = {r["sku"]: r for r in basis["rows"]}
    if len(goods) != len(basis["rows"]):
        return
    for row in logistics["rows"]:
        if row.get("status") not in {"crossed", "deeper", "reduced", "no-drop"}:
            continue
        sku = row["sku"]
        item = goods.get(sku)
        if not item or not item.get("refs") or not row.get("refs"):
            continue
        amount = cents(item["realization"])
        expense = cents(row["drag"])
        if cents(row["before"]) != amount or cents(row["after"]) != amount - expense:
            raise ValueError("SKU totals disagree")
        yield (amount - expense, sku, period, item["realizationLabel"],
               amount, expense, row["refs"], item.get("retainedUnits"))


def _accruals(comparison):
    # Both views are built from the same admitted pair by local_accruals.
    docs = comparison.get("reference388") or []
    pairs = comparison.get("bookedSku") or []
    if len(docs) != 2 or not pairs or comparison.get("skuIssues"):
        return
    current = docs[1]
    start = date.fromisoformat(current["month"])
    end = start + timedelta(days=current["days"] - 1)
    if start <= date.fromisoformat(docs[0]["month"]) or end < start:
        return
    period = f"{start}/{end}"
    evidence = defaultdict(dict)
    seen = set()
    for _, label, sku, _, amount, line, *_ in current["result"]:
        if type(line) is not int or line <= 0 or line in seen:
            return
        seen.add(line)
        field = booking_field(label)
        if field in ("sales", "delivery"):
            total, first = evidence[sku].get(field, (0, line))
            evidence[sku][field] = (total + amount, first)
    for item in pairs:
        sku = item["sku"]
        if not item.get("direct") or len(item["pair"]) != 2:
            continue
        row = item["pair"][1]
        proof = evidence[sku]
        if "sales" not in proof or "delivery" not in proof:
            continue
        sales, sale_line = proof["sales"]
        charge, fee_line = proof["delivery"]
        if sales != row["sales"] or -charge != row["delivery"]:
            continue
        yield (sales + charge, sku, period, "Реализация в начислениях Ozon",
               sales, -charge, [f"Начисления Ozon · {period} · примеры строк: "
                                f"реализация {sale_line}, логистика {fee_line}"], row["qty"])


def project(market, store, books, preview):
    hint = _NEED.get(market, "Проверьте площадку и магазин для этих XLSX.")
    hold = dict(status="hold", lines=[hint], refs=[])
    if not store or not books or market not in _NEED:
        return hold
    intake = preview.get("intake") or {}
    if intake.get("market", market) != market:
        return hold
    basis = preview.get("skuBasis") or {}
    direct = market == "ozon" and not basis.get("rows")
    try:
        rows = (_accruals(preview.get("comparison") or {}) if direct
                else _linked(basis, preview.get("skuLogistics") or {}))
        candidates = {}
        for net, sku, period, label, amount, fee, refs, qty in rows:
            if not sku.strip() or sku in candidates or fee < 0:
                return hold
            if not refs or not all(isinstance(ref, str) and ref.strip() for ref in refs):
                return hold
            # Non-positive bases cannot support a percentage comparison.
            rank = (0, net, sku) if amount <= 0 else (1, -Fraction(fee, amount), sku)
            candidates[sku] = (rank, net, period, label, amount, fee, refs, qty)
        if not candidates:
            return hold
        rank, net, period, label, amount, fee, refs, qty = min(candidates.values())
    except (ValueError, KeyError, TypeError, ArithmeticError, AttributeError):
        return hold

    sku = rank[2]
    lines = [
        "Доходность партии не рассчитана: продажи и возвраты не связаны с конкретной поставкой.",
        f"Перед повторной закупкой · SKU {sku} · {period}. {label}: {rub(amount)}.",
    ]
    if amount > 0:
        bp = (fee * 20000 + amount) // (2 * amount)
        lines.append(f"Наибольшая доля логистики среди проверенных SKU ({len(candidates)}): "
                     f"{rub(fee)} · {bp // 100},{bp % 100:02d} % от указанной суммы.")
    else:
        lines.append(f"База неположительная. Логистика {rub(fee)}; долю не считаем.")
    lines.append(f"После этой логистики: {rub(net)}. Это не прибыль.")
    if net > 0 and type(qty) is int and qty > 0:
        lines.append(f"На закупку и остальные затраты — не более {rub(net // qty)} "
                     f"на единицу отчёта ({qty} ед., округлено вниз).")
    if direct:
        lines.append("Только строки начислений за последний период. Возвраты отдельно не подтверждены.")
    lines.append(f"Сверьте по SKU {sku} документы приёмки с проданными и возвращёнными позициями, "
                 "затем сравните чистые поступления по закрытой партии с вложениями.")
    return dict(status="ok", lines=lines, refs=list(dict.fromkeys(refs)))

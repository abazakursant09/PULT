"""Owner checks for the current admitted upload. No forecasts added to booked amounts."""

import re


_RUB = re.compile(r"(?<![\w.,])(?:[+−-]\s*)?\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d{1,2})?\s*₽")


def _single_amount(facts):
    # Multiple amounts can have different bases. Never pick one by position.
    amounts = _RUB.findall(" · ".join(facts))
    return " · " + amounts[0] if len(amounts) == 1 else ""


_ACTIONS = (
    ("native", "Сверьте исходные операции с итогом отчёта"),
    ("shortage", "Проверьте доступный остаток и ближайшее поступление"),
    ("batches", "Сверьте выкупы и возвраты прошлой партии"),
    ("demand", "Сопоставьте спрос с днями наличия товара"),
    ("supply", "Перед заказом проверьте резерв, бюджет и срок поставки"),
)


def _texts(values):
    if not isinstance(values, (tuple, list)):
        return []
    return list(dict.fromkeys(v.strip() for v in values if isinstance(v, str) and v.strip()))


def _hold(hint):
    return dict(status="hold", lines=[hint], refs=[])


def project(market, store, books, preview):
    # Store and period were checked by intake. Only use this snapshot's proofs.
    if not books or not store or market not in ("wildberries", "ozon", "yandex"):
        return _hold("Загрузите отчёт одного подтверждённого магазина за выбранный период.")
    signals = preview.get("signals") or {}
    audit = preview.get("itemAudit") or {}
    owner = audit.get("owner") or {}
    lines, refs, seen = [], [], set()

    detail = None

    def add(action, facts, sources, headline=None):
        evidence = _texts(sources)
        if not evidence:
            return
        fresh = []
        for fact in _texts(facts):
            key = " ".join(fact.casefold().split()).rstrip(".")
            if key and key not in seen:
                seen.add(key)
                fresh.append(fact)
        if fresh:
            if not lines:
                lines.append("1. " + (headline or action + _single_amount(fresh)))
            else:
                lines.append(f"{len(lines)+1}. {action}: " + " · ".join(fresh))
            refs.extend(evidence)

    # sku_logistics already ranks the most affected SKU first. Do not rank
    # a forecast against booked charges or count an aggregate a second time.
    logistics = preview.get("skuLogistics") or {}
    for row in logistics.get("rows", []):
        if (row.get("status") in ("crossed", "deeper", "reduced")
                and all(row.get(k) for k in ("sku", "drag", "action", "refs"))):
            title = f"SKU {row['sku']} · доставка {row['drag']}"
            check = row["action"].partition(":")[0].strip()
            if not check or len(check) > 70:
                check = "Сверьте начисление за доставку"
            add(title, [row["action"]], row["refs"], f"{check} · {title}")
            if lines:
                detail = f"SKU {row['sku']} · {row['action']}"
                break
    if not lines:
        growth = preview.get("logisticsGrowth") or {}
        rows = [growth.get("total"), *(growth.get("rows") or [])]
        for row in rows:
            if row and row.get("label") and _texts(row.get("refs")):
                action = "Сверьте тариф и число доставок"
                amount = _single_amount(_texts([row.get("after")]))
                add(action, [row["label"]], row["refs"],
                    action + (" · текущий период" + amount if amount else ""))
                break

    hint = None
    for name, action in _ACTIONS:
        signal = signals.get(name)
        if not isinstance(signal, dict):
            continue
        facts = _texts(signal.get("lines"))
        if signal.get("status") == "hold" and facts and not hint:
            hint = facts[0]
        if signal.get("status") == "ok":
            add(action, facts, signal.get("refs"))

    gaps = _texts(owner.get("gaps"))
    warning = ""
    if owner.get("covered") is False:
        warning = "Сначала проверьте: " + (gaps[0] if gaps and len(gaps[0]) <= 65 else "полноту расходов по SKU")
    if not lines:
        return _hold(warning or hint or "Нужны строки расходов с привязкой к SKU или два сопоставимых периода начислений.")
    if detail and len(lines) == 1:
        lines.append(detail)
    if warning:
        lines.insert(0, warning + ". Прибыль не подтверждена.")
    return dict(status="ok", lines=lines, refs=list(dict.fromkeys(refs)))

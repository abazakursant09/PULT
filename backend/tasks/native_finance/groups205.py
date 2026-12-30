"""One store and period. Membership is supplied by the caller, never inferred."""


def _rub(value):
    whole, cents = divmod(abs(value), 100)
    digits = f"{whole:,}".replace(",", " ")
    return f"{'−' if value < 0 else ''}{digits},{cents:02d} ₽"


def _sale(item):
    qty = item.get("extra")
    if type(qty) is not int or qty <= 0:
        return None
    values = [item.get(k) for k in ("cost", "price", "offer", "fee_bps", "variable", "storage")]
    if any(type(x) is not int or x < 0 for x in values):
        return None
    cost, price, offer, bps, variable, storage = values
    if bps > 9999:
        return None

    def contribution(unit):
        fee = (unit * bps + 5000) // 10000
        return qty * (unit - fee - cost - variable)

    now = contribution(offer)
    later = contribution(price) - storage
    return now - later, now, later


def assess(items):
    """At most three findings. Never use weekly results to fill period gaps."""
    if not items:
        return []
    markets = {item.get("market") for item in items}
    if len(markets) != 1 or not markets <= {"wildberries", "ozon", "yandex"}:
        return ["Сравнивайте группы одного магазина и одной площадки за один период."]
    groups, seen, scenarios = {}, set(), []
    unassigned = 0
    for item in items:
        sku = item.get("sku")
        if not isinstance(sku, str) or not sku.strip() or sku.strip() in seen:
            return ["Сверьте SKU: нужна одна запись на товар без пропусков и дублей."]
        sku = sku.strip()
        seen.add(sku)
        group = item.get("group")
        if not isinstance(group, str) or not group.strip():
            unassigned += 1
            continue
        group = group.strip()
        groups.setdefault(group, []).append((sku, item.get("profit")))
        sale = _sale(item)
        if sale is not None:
            scenarios.append((sku, group, item["extra"], sale))

    totals, gaps = [], []
    for group, members in groups.items():
        missing = sorted(s for s, p in members if type(p) is not int)
        if missing:
            gaps.append((group, len(missing), missing[0]))
        else:
            totals.append((sum(p for _, p in members), group, len(members)))

    ranked = []
    for total, group, count in sorted(totals, key=lambda t: (t[0] >= 0, -abs(t[0]), t[1])):
        label = "убыток" if total < 0 else "прибыль" if total > 0 else "результат"
        ranked.append(f"«{group}» · {count} SKU: {label} за период {_rub(abs(total))}.")
    lines = []
    if gaps:
        group, count, sku = min(gaps, key=lambda gap: (-gap[1], gap[0]))
        lines.append(f"Без итога: неполных групп — {len(gaps)}. «{group}»: нет прибыли за период "
                     f"для {count} SKU. Проверьте SKU {sku}.")
    if unassigned:
        lines.append(f"Без группы: {unassigned} SKU. Уточните принадлежность; они не включены в расчёт.")
    if scenarios and len(lines) < 2:
        sku, group, qty, (delta, now, later) = min(
            scenarios, key=lambda s: (-abs(s[3][0]), s[0]))
        lines.append(f"Сценарий, не гарантия · «{group}», SKU {sku}, {qty} шт.: "
                     f"сейчас {_rub(now)}, позже с хранением {_rub(later)}. "
                     f"Разница сейчас минус позже: {_rub(delta)}.")
    return (ranked[:1] + lines + ranked[1:])[:3]

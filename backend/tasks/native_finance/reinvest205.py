"""Store-scoped what-if calculations. Only explicit free cash funds purchases."""


def _money(n):
    sign = "-" if n < 0 else ""
    return f"{sign}{abs(n) // 100},{abs(n) % 100:02d} ₽"


def _valid(n, minimum=0):
    return type(n) is int and n >= minimum


def _sale(row):
    qty = row.get("extra")
    keys = ("cost", "price", "offer", "fee_bps", "variable", "storage")
    values = [row.get(k) for k in keys]
    if not _valid(qty, 1) or not all(_valid(v) for v in values):
        return None
    cost, price, offer, fee, variable, storage = values
    if fee >= 10000 or offer > price or not price:
        return None

    def result(unit):
        commission = (unit * fee + 5000) // 10000
        return (unit - commission - variable - cost) * qty

    return result(offer), result(price) - storage


def _plan(options, budget):
    # Bounded knapsack. Keep only non-dominated (spend, forecast) states.
    if sum(price * qty for _, price, _, qty in options) <= budget:
        return {sku: qty for sku, _, _, qty in options}
    states = {0: (0, None)}
    work = 0
    for sku, price, gain, remaining in options:
        block = 1
        while remaining:
            qty = min(block, remaining)
            remaining -= qty
            block *= 2
            work += len(states)
            if work > 250_000:
                return None  # No approximate recommendation or partial plan.
            candidates = states.copy()
            for spent, (score, parent) in states.items():
                total = spent + qty * price
                forecast = score + qty * gain
                if total <= budget and forecast > candidates.get(total, (-1,))[0]:
                    candidates[total] = forecast, (sku, qty, parent)
            states = {}
            best = -1
            for spent in sorted(candidates):
                if candidates[spent][0] > best:
                    states[spent] = candidates[spent]
                    best = candidates[spent][0]
    node = states[max(states)][1]
    result = {}
    while node:
        sku, qty, node = node
        result[sku] = result.get(sku, 0) + qty
    return result


def assess(items, budget=None) -> list[str]:
    """buy/gain/limit must be validated upstream; no extrapolation from past profit."""
    rows = {}
    market = None
    for item in items:
        sku = item.get("sku")
        if not isinstance(sku, str) or not sku.strip():
            return ["Сверьте SKU перед распределением бюджета."]
        sku = sku.strip()
        if not rows:
            market = item.get("market")
        if market not in ("wildberries", "ozon", "yandex") or item.get("market") != market:
            return ["Выберите один магазин и одну площадку."]
        if sku in rows:
            old = rows[sku]
            if old != item or any(type(old[k]) is not type(item[k]) for k in old):
                return [f"SKU {sku}: устраните расхождение повторных строк."]
        rows[sku] = item
    if not rows:
        return []

    options, sales = [], []
    for sku, row in sorted(rows.items()):
        sale = _sale(row)
        if sale is not None:
            now, later = sale
            sales.append((abs(now - later), sku, now, later))
        buy, gain, limit = (row.get(k) for k in ("buy", "gain", "limit"))
        if (_valid(budget, 1) and _valid(buy, 1) and _valid(gain, 1)
                and _valid(limit, 1) and buy <= budget):
            options.append((sku, buy, gain, min(limit, budget // buy)))

    if not _valid(budget):
        lines = ["Укажите фактически свободный бюджет. Ожидаемые поступления не учитываются."]
    elif not budget:
        lines = ["Свободных денег нет. Закупки не планируем."]
    elif not options:
        lines = ["Нет доступной закупки с подтверждённой ценой, положительным прогнозом и спросом."]
    else:
        plan = _plan(options, budget)
        if plan is None:
            lines = ["Слишком много вариантов для точного расчёта. Сузьте список SKU."]
        else:
            spent = sum(price * plan.get(sku, 0) for sku, price, _, _ in options)
            effect = sum(gain * plan.get(sku, 0) for sku, _, gain, _ in options)
            lines = ["Закупка: " + "; ".join(f"SKU {sku} × {qty} шт." for sku, qty in sorted(plan.items())),
                     f"Вложить {_money(spent)} · остаток {_money(budget - spent)} · "
                     f"прогноз чистого результата +{_money(effect)}, не гарантия."]
    if sales:
        _, sku, now, later = max(sales, key=lambda x: x[0])
        lines.append(f"Сценарий распродажи · SKU {sku}, {rows[sku]['extra']} шт.: "
                     f"сейчас {_money(now)}, позже с хранением {_money(later)}; "
                     f"разница сейчас − позже: {_money(now - later)}. Не гарантия и не свободные деньги.")
    return lines

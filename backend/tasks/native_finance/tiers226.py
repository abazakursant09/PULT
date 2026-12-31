"""Exact whole-lot procurement for small, single-SKU scenarios."""


def _none(note):
    return dict(lots={}, prices={}, cost=None, note=note)


def _uint(value):
    return type(value) is int and value >= 0


def _options(offer, share, margin, ceiling):
    supplier = offer["supplier"]
    if type(supplier) is not str or not supplier or supplier.strip() != supplier:
        raise ValueError
    qty, defects, available, freight, packing = (
        offer[k] for k in ("qty", "defects", "available", "freight", "packing")
    )
    if not all(map(_uint, (qty, defects, available, freight, packing))) or defects >= qty:
        raise ValueError
    tiers = offer["tiers"]
    if not isinstance(tiers, list) or not tiers or len(tiers) > 100:
        raise ValueError
    rates = {}
    for tier in tiers:
        minimum, price = tier["minimum"], tier["price"]
        if not _uint(minimum) or not _uint(price) or minimum in rates:
            raise ValueError
        rates[minimum] = price

    # Thresholds use purchased units; shares use good units, including surplus.
    good = qty - defects
    thresholds = sorted(rates, reverse=True)
    price = None
    options = []
    for lots in range(1, min(available, share // good) + 1):
        purchased = lots * qty
        while thresholds and thresholds[-1] <= purchased:
            price = rates[thresholds.pop()]
        if price is None:
            continue
        cost = purchased * price + lots * (freight + packing)
        if cost <= min(ceiling, lots * good * margin):
            options.append((lots * good, cost, lots, price))
    return supplier, options


def optimize(offers, demand, budget, max_bps, net, target) -> dict:
    """Minimize spend, then surplus, then the sorted supplier allocation.

    Defects, freight and packing are per lot. Net and target are per good unit.
    Each supplier must meet the unit target; only demand earns revenue.
    """
    if (not isinstance(offers, list) or not 1 <= len(offers) <= 32
            or not all(map(_uint, (demand, budget, max_bps, net, target)))
            or not 1 <= demand <= 10_000 or not 1 <= max_bps <= 10_000):
        return _none("Проверьте параметры: до 32 предложений и до 10 000 единиц спроса.")
    share = demand * max_bps // 10_000
    margin = net - target
    ceiling = min(budget, demand * margin)
    choices = {}
    try:
        for offer in offers:
            supplier, options = _options(offer, share, margin, ceiling)
            if supplier in choices:
                return _none("Повтор поставщика в предложениях.")
            choices[supplier] = options
    except (KeyError, TypeError, ValueError):
        return _none("Проверьте данные поставщика и ценовые пороги.")

    # Equal output has identical future options, so only its cheapest plan matters.
    states = {0: (0, ())}
    work = 500_000
    for supplier, options in sorted(choices.items()):
        updated = states.copy()
        for units, (cost, plan) in states.items():
            if units >= demand:
                continue
            work -= len(options)
            if work < 0:
                return _none("Превышен предел точного расчёта. Сократите число вариантов.")
            for good, extra, lots, price in options:
                total = cost + extra
                if total > ceiling:
                    continue
                count = units + good
                candidate = (total, plan + ((supplier, lots, price),))
                if count not in updated or candidate < updated[count]:
                    updated[count] = candidate
        states = updated
    best = min(((cost, units, plan) for units, (cost, plan) in states.items()
                if units >= demand), default=None)
    if best is None:
        return _none("Нет закупки, покрывающей спрос с заданными ограничениями.")
    cost, units, plan = best
    return dict(lots={s: n for s, n, _ in plan}, prices={s: p for s, _, p in plan},
                cost=cost, note=f"Годных единиц: {units}. Сверх спроса: {units - demand}.")

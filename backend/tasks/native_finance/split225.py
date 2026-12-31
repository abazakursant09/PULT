"""Exact bounded whole-lot purchasing, in kopecks and usable units."""
from math import gcd


_LIMIT = "Задача превышает лимит точного расчёта. План не составлен."
_INVALID = "Проверьте спрос, бюджет, долю и данные поставщиков."
_INFEASIBLE = "Нельзя покрыть спрос целыми партиями в пределах бюджета и доли поставщика."


def _fail(note):
    return dict(lots={}, cost=None, note=note)


def _integer(value, minimum):
    return type(value) is int and minimum <= value < 2**63


def split(offers, demand, budget, max_bps) -> dict:
    if not (isinstance(offers, list) and _integer(demand, 1)
            and _integer(budget, 0) and _integer(max_bps, 1) and max_bps <= 10000):
        return _fail(_INVALID)
    if len(offers) > 128:
        return _fail(_LIMIT)

    cap = demand * max_bps // 10000
    suppliers = {}
    scale = capacity = 0
    for offer in offers:
        if not isinstance(offer, dict):
            return _fail(_INVALID)
        name = offer.get("supplier")
        good, price, available = (offer.get(k) for k in ("good", "total", "available"))
        if not (isinstance(name, str) and name and name == name.strip() and name not in suppliers
                and _integer(good, 1) and _integer(price, 0) and _integer(available, 0)):
            return _fail(_INVALID)
        count = min(available, cap // good)
        if price:
            count = min(count, budget // price)
        suppliers[name] = good, price, count
        if count:
            scale = gcd(scale, good)
            capacity += good * count
    if capacity < demand:
        return _fail(_INFEASIBLE)

    # Binary groups represent every permitted lot count without expanding stock.
    target = (demand + scale - 1) // scale
    groups = sum(count.bit_length() for _, _, count in suppliers.values())
    if target > 100_000 or target * groups > 2_000_000:
        return _fail(_LIMIT)

    # Above target, extra units have no value. Each path is an immutable snapshot.
    best = [None] * (target + 1)
    best[0] = (0, None)
    for name, (good, price, count) in sorted(suppliers.items()):
        block = 1
        while count:
            qty = min(block, count)
            units, cost = qty * (good // scale), qty * price
            for have in range(target - 1, -1, -1):
                state = best[have]
                if state is None or state[0] + cost > budget:
                    continue
                dest = min(target, have + units)
                candidate = state[0] + cost
                if best[dest] is None or candidate < best[dest][0]:
                    best[dest] = candidate, (name, qty, state[1])
            count -= qty
            block *= 2
    if best[target] is None:
        return _fail(_INFEASIBLE)
    cost, path = best[target]
    lots = {}
    while path:
        name, qty, path = path
        lots[name] = lots.get(name, 0) + qty
    return dict(lots=lots, cost=cost,
                note="Минимальная стоимость целых партий. Доля каждого поставщика "
                     "рассчитана от спроса с учётом всех закупленных годных единиц.")

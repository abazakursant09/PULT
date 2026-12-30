"""Exact bounded selection; ties prefer lower cost, then input order."""
from itertools import product


_MAX_VISITS = 5_000_000  # Candidate slots across the full Cartesian product.


def _money(value):
    return type(value) is int and value >= 0


def _name(value):
    return isinstance(value, str) and bool(value) and value.strip() == value


def _reject(note):
    return dict(selected=[], cost=None, note=note)


def allocate(groups: list, terms: dict, budget: int) -> dict:
    if not isinstance(groups, list) or not isinstance(terms, dict) or not _money(budget):
        return _reject("Проверьте бюджет, варианты и условия поставщиков.")

    choices = []
    products = set()
    combinations = 1
    for group in groups:
        if not isinstance(group, list):
            return _reject("Варианты товара должны быть списком.")
        if not group:
            continue
        combinations *= len(group) + 1
        if combinations * (len(choices) + 1) > _MAX_VISITS:
            return _reject("Слишком много вариантов для точного расчёта.")
        item = None
        for candidate in group:
            if not isinstance(candidate, dict) or not all(
                _money(candidate.get(k)) for k in ("goods", "packing", "value")
            ):
                return _reject("Проверьте суммы в вариантах закупки.")
            name, supplier = candidate.get("product"), candidate.get("supplier")
            if (not _name(name) or name in products or (item is not None and item != name)):
                return _reject("Каждому товару должна соответствовать одна группа.")
            item = name
            rule = terms.get(supplier) if _name(supplier) else None
            if (not isinstance(rule, dict) or not _money(rule.get("minimum"))
                    or not _money(rule.get("freight")) or "free" not in rule
                    or (rule["free"] is not None and not _money(rule["free"]))):
                return _reject("Не подтверждены условия поставщика.")
        products.add(item)
        choices.append([*group, None])

    best = []
    best_cost = best_gain = 0
    for plan in product(*choices):
        merchandise = {}
        headroom = {}
        cost = value = 0
        for candidate in plan:
            if candidate is None:
                continue
            supplier = candidate["supplier"]
            if 'required' in candidate:
                headroom[supplier]=headroom.get(supplier,0)+candidate['value']-candidate['required']-candidate['goods']-candidate['packing']
            merchandise[supplier] = merchandise.get(supplier, 0) + candidate["goods"]
            cost += candidate["goods"] + candidate["packing"]
            value += candidate["value"]
        if cost > budget:
            continue
        for supplier, goods in merchandise.items():
            rule = terms[supplier]
            if goods < rule["minimum"]:
                break
            if rule["free"] is None or goods < rule["free"]:
                if supplier in headroom and headroom[supplier] < rule["freight"]:
                    break
                cost += rule["freight"]
        else:
            gain = value - cost
            if cost <= budget and (gain, -cost) > (best_gain, -best_cost):
                best = [c for c in plan if c is not None]
                best_gain, best_cost = gain, cost

    note = ("Выбран вариант с максимальной чистой выгодой." if best else
            "В пределах бюджета нет допустимой закупки с положительной выгодой.")
    return dict(selected=best, cost=best_cost, note=note)

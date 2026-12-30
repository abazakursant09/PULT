"""Exact purchase allocation in kopecks, scoped to one store."""
from .reinvest205 import _plan

_MAX_ROWS = 1000
_MAX_SKU = 256
_MAX_INT = 2**53 - 1


def allocate(budget, options):
    """Return an empty plan if nothing qualifies; None on invalid input or work limit."""
    if (type(budget) is not int or not 0 <= budget <= _MAX_INT
            or not isinstance(options, list) or len(options) > _MAX_ROWS):
        return None

    rows = {}
    for row in options:
        if not isinstance(row, dict):
            return None
        sku = row.get("sku")
        if not isinstance(sku, str) or not 0 < len(sku) <= _MAX_SKU or not sku.strip():
            return None
        sku = sku.strip()
        confirmed = row.get("confirmed")
        if type(confirmed) is not bool:
            return None
        values = (row.get("cost"), row.get("gain"), row.get("limit"))
        if confirmed:
            if any(type(n) is not int or not -_MAX_INT <= n <= _MAX_INT for n in values):
                return None
            if values[0] <= 0 or values[2] < 0:
                return None
        else:
            values = None
        if rows.setdefault(sku, values) != values:
            return None

    choices = []
    for sku, values in sorted(rows.items()):
        if values is None:
            continue
        cost, gain, limit = values
        qty = min(limit, budget // cost)
        if qty and gain > 0:
            choices.append((sku, cost, gain, qty))

    orders = _plan(choices, budget)
    if orders is None:
        return None
    spent = sum(rows[sku][0] * qty for sku, qty in orders.items())
    gain = sum(rows[sku][1] * qty for sku, qty in orders.items())
    if gain > _MAX_INT:
        return None
    return dict(orders=orders, spent=spent, gain=gain)

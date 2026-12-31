"""Autofill from one rendered portfolio204 snapshot; never use balance as stock."""
from collections import Counter


def _number(value, minimum=0):
    return value if type(value) is int and value >= minimum else None


def attach(report):
    items = report.get('items') or []
    counts = Counter(r['sku'].strip() for r in items if isinstance(r.get('sku'), str))
    mixed = len({r.get('market') for r in items}) > 1
    for row in items:
        auto = row['auto207'] = dict.fromkeys(('sold', 'days', 'stock', 'needed', 'cost', 'extra'))
        sku = row.get('sku')
        if mixed or not isinstance(sku, str) or not sku.strip() or counts[sku.strip()] != 1:
            continue
        sold = _number(row.get('sold'))
        days = _number(row.get('days'), 1)
        stock = _number(row.get('stock'))
        horizon = _number(row.get('horizon'), 1)
        auto.update(sold=sold, days=days, stock=stock, cost=_number(row.get('cost'), 1))
        if sold is None or days is None or horizon is None:
            continue
        needed = auto['needed'] = (sold * horizon + days - 1) // days
        extra = _number(row.get('extra'))
        if stock is not None and extra == max(0, stock - needed):
            auto['extra'] = extra
    return report

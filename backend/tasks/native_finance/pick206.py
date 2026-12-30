"""Select original rows from one rendered portfolio204 snapshot."""
from collections import Counter

from . import excess204


def pick(items):
    counts = Counter(r['sku'].strip() for r in items if isinstance(r.get('sku'), str))
    selected = []
    for row in items:
        sku = row.get('sku')
        if not isinstance(sku, str) or not sku.strip() or counts[sku.strip()] != 1:
            continue
        extra, cost, stock = (row.get(k) for k in ('extra', 'cost', 'stock'))
        if not all(type(n) is int and n > 0 for n in (extra, cost, stock)) or extra > stock:
            continue
        # Reject stale projections after edits to the stock or demand inputs.
        if any(k in row for k in ('sold', 'days', 'horizon')):
            if excess204.assess([row])[sku]['extra'] != extra:
                continue
        selected.append(row)
    return sorted(selected, key=lambda r: (-(r['extra'] * r['cost']), r['sku']))

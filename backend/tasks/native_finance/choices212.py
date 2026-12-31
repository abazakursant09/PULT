"""Profitable alternatives for one target. Waiting is the implicit zero."""
from datetime import date


def choices(risk, transfers):
    if not risk or risk.get('reason'):
        return []
    units = risk.get('units')
    if 'units' in risk and (type(units) is not int or units <= 0):
        return []

    options = {}

    def add(kind, donor, label, fee, net, qty, eta):
        if (not all(type(n) is int for n in (fee, net, qty))
                or fee < 0 or net <= 0 or qty <= 0 or (units is not None and qty > units)
                or not isinstance(label, str) or not label.strip()):
            return
        try:
            if date.fromisoformat(eta).isoformat() != eta:
                return
        except (TypeError, ValueError):
            return
        # A display label is not a distinct offer. Price and timing are.
        key = (kind, donor, fee, net, qty, eta)
        row = dict(kind=kind, label=label, fee=fee, net=net, qty=qty, eta=eta)
        if donor is not None:
            row['donor'] = donor
        options.setdefault(key, row)

    fast = risk.get('express')
    if fast and fast.get('worth') is True:
        add('fast', None, 'Ускорить поставку', fast.get('fee'), fast.get('net'),
            fast.get('saved'), fast.get('eta'))
    for move in transfers or ():
        donor = move.get('donor')
        if move.get('kind') == 'move' and isinstance(donor, str) and donor.strip():
            add('move', donor, move.get('label'), move.get('fee'), move.get('net'),
                move.get('qty'), move.get('eta'))
    return sorted(options.values(), key=lambda r: (
        -r['net'], r['fee'], r['eta'], r['kind'], r.get('donor', ''), -r['qty']))

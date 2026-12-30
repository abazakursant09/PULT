"""Recover the reported closing snapshot, never carry stock forward."""
from .calendar209 import calendar
from .coverage208 import _day


def repair(rows, start, end, sku):
    rows = list(rows or ())
    result = dict(stock=None, incoming=None, **calendar(rows, start, end, sku))
    last = _day(end)
    # No missing dates and no count means the calendar itself was rejected.
    if (last is None or last.isoformat() in result['missing']
            or (result['availableDays'] is None and not result['missing'])):
        return result

    closing = [row for row in rows if row.get('sku') == sku and _day(row.get('date')) == last]
    if not closing:
        return result
    # calendar has checked all warehouse keys and available quantities.
    # This total retains the input's semantics; it does not certify WB free stock.
    result['stock'] = sum(row['available'] for row in closing)
    incoming = [row.get('incoming') for row in closing]
    if all(type(n) is int and n >= 0 for n in incoming):
        result['incoming'] = sum(incoming)
    return result

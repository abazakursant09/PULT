"""Conservative unit profit from a closed profit205 snapshot and seller quantities."""
from . import profit205


def unit(report, audit, memory, revision, names):
    rows = report.get('items') or []

    def hold(reason):
        return {r['sku']: dict(gain=None, qty=None, reason=reason) for r in rows}

    if not revision or not audit or not memory:
        return hold('Нужны подтверждённые расходы и количество за текущий период.')
    if len({r['sku'] for r in rows}) != len(rows):
        return hold('Проверьте повтор SKU в отчёте.')
    try:
        items, gap = profit205.calculate(report, audit, memory, revision, names or {})
    except (ArithmeticError, KeyError, TypeError, ValueError):
        return hold('Проверьте данные расчёта прибыли за период.')
    if gap or not items:
        return hold('Проверьте: ' + (gap or 'полноту расчёта прибыли') + '.')

    period = audit['owner']['period']
    # seller_memory appends edits. Match calculate's last-write rule, even
    # when the latest record no longer supplies a manual quantity.
    saved = {p['sku']: p.get('qty') for p in memory['prices']
             if p['revision'] == revision and p['period'] == period}
    source = {r['sku']: r['qty'] for r in audit['items']}
    sales = {r['sku']: r.get('sold') for r in rows}
    result = hold('Подтвердите количество SKU в себестоимости за этот период.')
    for item in items:
        sku = item['sku']
        raw = saved.get(sku)
        if raw is None and sales[sku] in (None, source[sku]):
            raw = source[sku]
        if isinstance(raw, str) and raw.isascii() and raw.isdecimal():
            raw = int(raw)
        if type(raw) is not int or raw <= 0:
            continue
        if source[sku] is not None and (type(source[sku]) is not int or source[sku] != raw):
            result[sku]['reason'] = 'Количество в отчёте и в себестоимости расходится.'
            continue
        if type(item['profit']) is int:
            # Floor toward minus infinity: never overstate a gain or shrink a loss.
            result[sku] = dict(gain=item['profit'] // raw, qty=raw, reason='')
    return result

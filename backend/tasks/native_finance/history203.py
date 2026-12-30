"""Store-scoped turnover: never add daily stock levels to the closing snapshot."""
from collections import defaultdict
from datetime import date, timedelta
from . import turn203, slow203, allocation203


def project(market, stocks, latest):
    observations = defaultdict(list)
    for row in stocks:
        observations[row['sku']].append(row)
    sales = {row['sku']: row for row in latest}
    lines, refs, balances = [], [], []
    for sku, history in sorted(observations.items()):
        if sku not in sales:
            lines.append(f'SKU {sku}: нет строки на последнюю дату. Остаток не считаем нулевым.')
            refs.append(history[-1]['ref'])
            continue
        last = sales[sku]
        # The 12-line limit is for display only, not the per-SKU closing inventory.
        balances.append(dict(sku=sku, date=last['date'],
                             units=sum(r['available'] for r in history if r['date']==last['date'])))
        days, end = last['days'], last['date']
        start = (date.fromisoformat(end) - timedelta(days=days-1)).isoformat() if days else history[0]['date']
        rows = [dict(row, market=market, sold=last['sold'], days=days, start=start, end=end)
                for row in history if start <= row['date'] <= end]
        if not days or last['sold'] is None:
            lines.append(f'SKU {sku}: для оборачиваемости нужны продажи в штуках за тот же период. Платежи не заменяют количество.')
        else:
            lines.extend(turn203.assess(rows))
        if len({r['date'] for r in rows}) > 1:
            lines.extend(slow203.assess(rows))
            if market != 'wildberries':
                lines.extend(allocation203.assess(rows))
        refs.extend([rows[0]['ref'], rows[-1]['ref'], *last['sales_refs'][:2]])
    return dict(status='ok', balances=balances, lines=lines[:12], refs=list(dict.fromkeys(refs))[:16],
                omitted=max(0,len(lines)-12))


def value_stock(report, revision, prices):
    """Cost valuation for the displayed snapshot; not a loss or cash available."""
    from decimal import Decimal
    from .expense_audit import rub
    from .demand201 import _span
    if not report or not revision:
        return
    by_sku = {}
    for price in prices:
        if price.get('revision') == revision:
            by_sku[price['sku']] = price
    for item in report.get('balances', []):
        price = by_sku.get(item['sku'])
        if not price:
            continue
        try:
            if _span(price['period'])[1].isoformat() != item['date']:
                continue
            pack = int(price['pack'])
            cents = Decimal(price['price'].replace(',', '.')) * 100
            if not cents.is_finite() or cents <= 0 or int(cents) != cents or pack < 1:
                continue
        except (ArithmeticError, ValueError, TypeError, KeyError):
            continue
        value = int(cents) * pack * item['units']
        report['lines'].append(f"SKU {item['sku']} · оценка запаса по вашей себестоимости на {item['date']}: "
                               f"{item['units']} × {pack} × {rub(int(cents))} = {rub(value)}. Это не убыток.")

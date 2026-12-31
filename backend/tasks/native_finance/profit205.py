"""Only closed, attributable profit. No allocation of shared costs by revenue."""
from decimal import Decimal
from datetime import date, timedelta
import json
from . import matrix205, groups205, exit205
from .demand201 import _span


def _money(value):
    return int(Decimal(value.replace(',', '.')) * 100)


def calculate(report, audit, memory, revision, names):
    owner = audit.get('owner') or {}
    period = owner.get('period')
    if not period or not owner.get('covered') or owner.get('gaps'):
        gaps = ', '.join(owner.get('gaps', [])[:3])
        return None, gaps or 'полноту начислений, возвратов и расходов по каждому SKU'
    start, end = _span(period)
    if (start.isoformat(), end.isoformat()) != (report['start'], report['end']):
        return None, 'совпадение периода продаж и расходов'
    confirmation = memory.get('expenses', {}).get(period) or {}
    if not confirmation.get('complete') or confirmation.get('revision') != revision:
        return None, 'прочие расходы, налоги и подтверждение полноты на вкладке «Себестоимость»'
    costs = confirmation.get('values')
    if not costs or len(costs) != 2 or not all(costs):
        return None, 'прочие расходы и налоги за период'
    shared = int(owner['shared'])
    overhead = sum(map(_money, costs))
    rows = audit['items']
    if not rows or len({r['sku'] for r in rows}) != len(rows) or {r['sku'] for r in rows} != {i['sku'] for i in report['items']}:
        return None, 'полное совпадение товаров отчёта и расчёта расходов'
    if len(rows)>1 and (shared or overhead):
        return None, 'распределение общих расходов и налогов по SKU; пропорции не предполагаем'
    prices = {p['sku']:p for p in memory.get('prices',[]) if p['revision']==revision and p['period']==period}
    items = []
    for row in rows:
        sku = row['sku']
        p = prices.get(sku)
        if row.get('limited') or row['period'] != period:
            return None, f'расходы SKU {sku} за весь период'
        if not p or not p.get('pack') or not (row['qty'] or p.get('qty')) or _money(p['price'])<=0:
            return None, f'количество и себестоимость SKU {sku}'
        qty = int(row['qty'] or p['qty'])
        cost = _money(p['price'])*int(p['pack'])
        result = row['amount']-row['delivery']-sum(row['fees'].values())-qty*cost-shared-overhead
        items.append(dict(sku=sku,market=report['items'][0]['market'],profit=result,
                          group=names.get(sku),weekly_profit=None))
    return items, None


def describe(items):
    matrix = matrix205.assess(items)
    lines = [f"SKU {sku} · {result['line']}" for sku,result in matrix.items()]
    if any(row.get('group') for row in items):
        lines.extend(groups205.assess(items))
    if any(row['profit'] < 0 for row in items):
        lines.extend(exit205.assess(items))
    return lines


def four_weeks(windows, memory, names, end):
    """Only compare four contiguous closed weeks for the same set of SKUs."""
    cursor = date.fromisoformat(end)
    if cursor.weekday()!=6:
        return []
    by_end = {}
    for window in windows:
        audit = window.get('itemAudit') or {}
        period = (audit.get('owner') or {}).get('period')
        if not period:
            continue
        start, stop = _span(period)
        if (stop-start).days != 6 or stop.weekday()!=6:
            continue
        if stop in by_end:
            return []
        by_end[stop] = (window, audit, start)
    history = {}
    for offset in range(3,-1,-1):
        day=cursor-timedelta(days=offset*7)
        if day not in by_end:
            return []
        window, audit, start=by_end[day]
        rows=audit['items']
        if not rows:
            return []
        context=dict(start=start.isoformat(),end=day.isoformat(),
                     items=[dict(sku=r['sku'],market=window['market']) for r in rows])
        items, gap=calculate(context,audit,memory,window['revision'],names)
        if gap or (history and set(history)!={i['sku'] for i in items}):
            return []
        for item in items:
            series=history.setdefault(item['sku'],dict(item,profit=0,weekly_profit=[]))
            series['profit']+=item['profit']
            series['weekly_profit'].append(item['profit'])
    return list(history.values())


def attach(data, memory, db, channel, market):
    report = data.get('signals',{}).get('portfolio')
    if not report or data.get('insightPeriods'):
        return
    names = (data.get('productGroups') or {}).get('names',{})
    items, missing = calculate(report, data.get('itemAudit') or {}, memory, data['revision'], names)
    report['profitLines'] = ['Для расчёта проверьте: '+missing+'.'] if missing else describe(items)
    if (items and date.fromisoformat(report['end']).weekday()==6
            and db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='trends_v1'").fetchone()):
        windows=(dict(json.loads(row[0]),market=market) for row in db.execute(
            "SELECT payload FROM trends_v1 WHERE channel=? ORDER BY period DESC LIMIT 52",(channel,)))
        weeks=four_weeks(windows,memory,names,report['end'])
        if weeks:
            report['profitLines']=['Последние 4 полные недели по '+report['end']+':',*describe(weeks)]

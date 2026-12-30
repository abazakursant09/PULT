"""One report, one store, comparable sales only. All money is in kopecks."""
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from . import demand201
from .delivery_watch import cents

BASE = {'wildberries':'к перечислению за товар после комиссии и возвратов',
        'yandex':'платежи покупателей за вычетом связанных возвратов',
        'ozon':'реализация по начислениям за вычетом возвратов'}


def _facts(market, books, preview):
    basis = preview.get('skuBasis') or {}
    amounts, refs, weekly = {}, [], {}
    if basis.get('rows'):
        start, end, units, _ = demand201._basis(basis)
        for row in basis['rows']:
            if not row.get('refs'):
                continue
            amounts[row['sku']] = cents(row.get('realization'))
            refs.extend(row['refs'][:2])
        if market == 'yandex':
            units = {}
    elif market == 'ozon' and preview.get('comparison'):
        pair = preview['comparison']
        if not pair.get('bookedSku'):
            # A SKU can disappear between months. Validate the latest ledger
            # independently; never fabricate the previous month's metrics.
            from .owner_profit import booking_field
            latest = defaultdict(lambda:dict(qty=0,sales=0,refunds=0))
            for _,kind,sku,qty,amount,*_ in pair['reference388'][-1]['result']:
                field = booking_field(kind)
                if not field or not sku or (field!='sales' and amount>0):
                    return None
                if field=='sales':
                    latest[sku]['qty']+=qty
                    latest[sku]['sales']+=amount
                elif field=='refunds':
                    latest[sku]['refunds']-=amount
            pair = dict(pair,bookedSku=[dict(sku=k,direct=True,pair=[None,v]) for k,v in latest.items()])
        start, end, units, _ = demand201._accruals(books, pair)
        for entry in pair['bookedSku']:
            current = entry['pair'][1]
            if entry['direct'] and entry['sku'] in units:
                amounts[entry['sku']] = current['sales'] - current['refunds']
                refs.extend(units[entry['sku']][1])
        # Four consecutive seven-day windows ending on the last report date.
        # A window with no observed sale isn't proof of zero demand.
        groups = defaultdict(lambda: [0]*4)
        for day, kind, sku, quantity, *_ in pair['reference388'][-1]['result']:
            offset = (end.day-day)//7
            if kind == 'Сумма реализации' and sku in units and 0 <= offset < 4:
                groups[sku][3-offset] += quantity
        weekly = {sku:series for sku,series in groups.items() if all(series)}
    else:
        return None
    return start, end, amounts, units, weekly, refs


def build(market, books, preview, stocks):
    try:
        facts = _facts(market, books, preview)
    except (ValueError, KeyError, TypeError, IndexError, ArithmeticError):
        return None
    if not facts:
        return None
    start, end, amounts, units, weekly, refs = facts
    if not refs or not amounts or end >= date.today():
        return None
    closing = defaultdict(list)
    history = defaultdict(list)
    for row in stocks or []:
        history[row['sku']].append(row)
        if row['date'] == end.isoformat():
            closing[row['sku']].append(row)
    items = []
    from .repair210 import repair
    for sku in sorted(set(amounts) | set(closing)):
        rows = closing[sku]
        dates = repair(history[sku],start,end,sku) if market!='wildberries' and history[sku] else {}
        balance = sum(r['available'] for r in rows) if rows else None
        incoming = sum(r['incoming'] for r in rows) if rows and all(r.get('incoming') is not None for r in rows) else None
        items.append(dict(sku=sku,market=market,revenue=amounts.get(sku),weekly=weekly.get(sku),
                          stock=dates.get('stock'),balance=balance,
                          sold=units.get(sku,(None,))[0],days=(end-start).days+1,
                          availableDays=dates.get('availableDays'),
                          stockMissing=dates.get('missing',[]),stockAbsent=dates.get('absent',[]),
                          cost=None,lead=None,incoming=incoming if market=='wildberries' else dates.get('incoming'),horizon=30))
    report = dict(status='ok',items=items,start=start.isoformat(),end=end.isoformat(),
                  profitLines=['Проверьте полноту расходов, количество и себестоимость по SKU. Оборот не заменяет прибыль.'],
                  refs=list(dict.fromkeys(refs))[:8]+[row['ref'] for rows in closing.values() for row in rows][:8])
    render(report)
    from .buy208 import enrich
    enrich({'signals': {'portfolio': report}}, {})
    return report


def render(report, budget=None):
    from . import abc204, actions204, capital204, excess204, options204, budget204
    from .expense_audit import rub
    items = report['items']
    market = items[0]['market']
    grades = abc204.assess(items)
    excess = excess204.assess(items)
    for row in items:
        sku = row['sku']
        row.update(abc=grades[sku]['abc'],xyz=grades[sku]['xyz'],
                   extra=excess[sku]['extra'],value=excess[sku]['value'])
    lines = [f"{report['start']} — {report['end']} · ABC среди SKU отчёта: {BASE[market]}. Не прибыль."]
    actions = actions204.assess(items)
    if actions:
        lines.append(actions[0].replace('в излишке','возможный избыток'))
    ranked = sorted(items,key=lambda r: (-(r['value'] or 0),-(r['extra'] or 0),-(r['revenue'] or 0),r['sku']))
    for row in ranked:
        sku = row['sku']
        amount = rub(row['revenue']) if row['revenue'] is not None else 'сумма не подтверждена'
        label = grades[sku]['line'].replace('ABC по обороту до расходов:', 'ABC:')
        lines.append(f"SKU {sku} · {amount} · {label}")
        if row['balance'] is not None:
            lines.append(excess[sku]['line'])
    if any(r['balance'] is not None for r in items):
        lines.extend(capital204.assess(items)[:2])
        lines.extend(options204.assess(ranked[:1]))
        lines.extend(budget204.assess(items, budget)[:2])
    else:
        lines.append('Для оценки денег в запасах добавьте остатки на конец периода.')
    from .pick206 import pick
    from .fill207 import attach
    attach(report)
    report.update(lines=lines[:12],omitted=max(0,len(lines)-12),
                  clearanceOrder=[r['sku'] for r in pick(items)])


def reprice(report, revision, prices, profile=None):
    """Only explicit seller prices within this store, snapshot and period."""
    import json
    if not report or not revision:
        return
    costs = {}
    period = report['start'] + '/' + report['end']
    for p in prices:
        if p.get('revision') == revision:
            start,end = demand201._span(p['period'])
            if (start.isoformat(),end.isoformat()) == (report['start'],report['end']):
                costs[p['sku']] = int(Decimal(p['price'].replace(',','.'))*100)*int(p['pack'])
    if profile and report['items'][0]['market']=='ozon':
        by_id = {json.dumps([r['sku'],'ед. отчёта'],ensure_ascii=False,separators=(',',':')):r['sku']
                 for r in report['items']}
        for p in profile['prices']:
            if p['period']==period and p['id'] in by_id:
                costs[by_id[p['id']]]=int(Decimal(p['price'].replace(',','.'))*100)
    for row in report['items']:
        cost=costs.get(row['sku'])
        row['cost']=cost if cost and cost>0 else None
    render(report)

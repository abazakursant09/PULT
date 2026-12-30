"""One admitted snapshot. Never infer net profit from sales or an order from stock alone."""
from .forecast208 import forecast
from .limit208 import limit
from .turn208 import turn
from .unit208 import unit
from .needs209 import needs


def _ranges(dates):
    from datetime import date
    runs=[]
    for day in dates:
        if not runs or (date.fromisoformat(day)-date.fromisoformat(runs[-1][-1])).days!=1:
            runs.append([])
        runs[-1].append(day)
    return ', '.join(r[0] if len(r)==1 else r[0]+' — '+r[-1] for r in runs)


def enrich(data, memory):
    report=(data.get('signals') or {}).get('portfolio')
    if not report or report.get('status')!='ok' or data.get('insightPeriods'):
        return
    revision=data.get('revision')
    audit=data.get('itemAudit') or {}
    profits=unit(report,audit,memory,revision,{}) if revision and memory.get('version') else {}
    for item in report.get('items',[]):
        a=item.get('auto207')
        if not a:
            continue
        p=profits.get(item['sku']) or {}
        gain=p.get('gain')
        stock,days,sold,cost=(a[k] for k in ('stock','days','sold','cost'))
        incoming=item.get('incoming')
        if sold is None:
            sold=p.get('qty')
        needed=forecast(sold,days,item.get('availableDays'))
        history=item.get('history209')
        if history:
            sold,days,needed=history['sold'],history['days'],history['needed']
        if p.get('qty') is not None and a.get('sold') not in (None,p['qty']):
            needed=None
            gain=None
            p={'reason':'Сверьте количество продаж и выкупленных единиц.'}
        cap=limit(needed,stock,incoming,cost,gain)
        reason=[]
        if gain is None:
            reason.append(p.get('reason') or 'Подтвердите себестоимость и расходы за этот период.')
        if gain is not None and gain<=0:
            cap=0
            reason.append('Нет положительной прибыли на единицу.')
        elif needed is not None and stock is not None and stock>=needed:
            cap=0
            reason.append('Свободного запаса хватает на 30 дней.')
        else:
            if sold is None:
                reason.append('Добавьте продажи в штуках за период.')
            if stock is None:
                reason.append('Нужен свободный остаток на конец периода.')
            elif needed is None:
                reason.append('Проверьте ежедневное наличие за весь период продаж (от 7 дней).')
            if incoming is None:
                reason.append('Уточните количество в пути.')
            if not cost:
                reason.append('Укажите себестоимость.')
        item['buy208']=dict(gain=gain,limit=cap,needed=needed,reason=' '.join(reason),
                            cover=turn(stock,sold,days)['days'] if needed is not None else None)
        buy=item['buy208']
        if item.get('conflict209'):
            buy.update(limit=None,needed=None,cover=None,reason='Сверьте пересечения периодов XLSX. Автоматический лимит не рассчитан.')
            continue
        hints=[]
        if history:
            hints.append(f"С {history['start']}: {sold} шт. за {days} дн. · на 30 дней нужно {needed} шт.")
            if history['buffer'] is not None:
                hints.append(f"В том числе страховой запас: {history['buffer']} шт.")
            if history['season']:
                hints.append('Учтена сезонность по прошлым годам.')
        if cap is None:
            if gain is None and p.get('reason'):
                hints.append(p['reason'])
            hints.extend(needs(item['market'],report['start'],report['end'],item))
            if item.get('stockMissing'):
                hints.append('Нет полных остатков: '+_ranges(item['stockMissing'])+'.')
            if item.get('stockAbsent'):
                hints.append('Без товара: '+_ranges(item['stockAbsent'])+'.')
        else:
            hints.extend(reason)
        buy['reason']=' '.join(dict.fromkeys(hints))


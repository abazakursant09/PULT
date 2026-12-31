"""Per-lot recovery. No claim amount or profit is inferred from the plan."""
from .archive216 import history
from .cost217 import cost
from .opportunity217 import opportunity
from .offset217 import offset
from .draft217 import draft
from .journal217 import read


def evaluate(plan, receipt, events):
    if (receipt['batch'],receipt['sku']) != (plan['batch'],plan['sku']):
        raise ValueError('Different lot')
    if receipt['status'] not in ('complete','short','over'):
        return None
    # Frozen inputs belong to the same registered lot. Never use today's price.
    facts=plan.get('basis217') or {}
    unit=facts.get('cost') if facts.get('costRef') else None
    if type(unit) is not int or unit<=0:
        unit=None
    packed=receipt.get('packed')
    if facts.get('dispatchRef'):
        if packed is not None and packed!=facts.get('dispatched'):
            return dict(state='hold',reason='Количество по отгрузке расходится с упаковкой. Сверьте документы.')
        packed=facts.get('dispatched')
    basis=cost(dict(receipt,packed=packed),unit)
    missing=basis['missing']
    if missing is None:
        return dict(state='hold',reason='Нужно фактически отгруженное количество. План его не заменяет.')
    scope=('market','store','sku','batch')
    if events is None:
        if not missing:
            return None
        return dict(state='hold',reason=f'Расхождение: {missing} шт. Сверьте компенсации и последующие поступления по партии.')
    if any(any(row.get(k)!=plan[k] for k in scope) for row in events):
        return dict(state='hold',reason='Сверьте принадлежность операций партии.')
    if not missing:
        if events:
            return dict(state='hold',reason='По новой сверке недостачи нет. Сверьте прежние компенсации и возвраты товара.')
        return None
    result=offset(missing,unit,events)
    if result['status']!='ok':
        return dict(state='hold',reason=result['reason'])
    remaining=missing-result['restored']
    gap=opportunity(remaining,facts.get('margin'),facts.get('gap')) if facts.get('demandRef') else {}
    outstanding=result['outstanding']
    closed=not remaining or outstanding==0
    case=dict(receipt,**{k:plan[k] for k in ('market','store')},packed=packed,
              restored=result['restored'],paid=result['paid'],outstanding=outstanding)
    # Seller's private cost and potential margin must never be copied into an appeal.
    message=None if closed else draft(dict(case,outstanding=None))
    return dict(state='closed' if closed else 'open',missing=missing,value=basis['value'],
                remaining=remaining,restored=result['restored'],paid=result['paid'],
                outstanding=outstanding,potential=gap.get('potential'),draft=message,
                sources=list(dict.fromkeys(r['ref'] for r in events))[:8])


def attach(db,channel,market,store,receipts,checks=None):
    plans={(p['sku'],p['batch']):p for p in history(db,channel)
           if (p['market'],p['store'])==(market,store)}
    from .verified218 import bind
    updates=bind(list(plans.values()),checks)
    applied=set()
    for row in receipts:
        plan=plans.get((row['sku'],row['batch']))
        if plan:
            events=read(db,channel,plan,require_snapshot=True)
            extra=updates.get((row['sku'],row['batch']),[])
            if extra is None:
                row['recovery217']=dict(state='hold',reason='Сверьте версию отчёта и привязку выплаты к партии.')
            else:
                result=evaluate(plan,row,events+extra if events is not None else None)
                row['recovery217']=result
                if result and result['state'] in ('open','closed'):
                    applied.update(e['ref'] for e in extra)
    if checks and applied:
        from .queue218 import queue
        checks.update(queue([i for i in checks['items'] if i['ref'] not in applied]))

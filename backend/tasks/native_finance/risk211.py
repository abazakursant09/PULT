"""One confirmed pending lot per SKU. All money in kopecks, no shipment writes."""
from .delay211 import delay
from .gap211 import gap
from .lost211 import lost
from .express211 import express
from .move211 import move
from .rescue211 import rescue


def forecast(item,end,events):
    pending=[r for r in events if r.get('complete') is False]
    if not pending and not item.get('incoming'):
        return None
    def hold(reason):
        return dict(reason=reason)
    if not pending or any(row!=pending[0] for row in pending):
        return hold('Нужны количество и дата доступности по каждой партии в пути.')
    lot=pending[0]
    qty=lot.get('qty')
    if (not isinstance(lot.get('batch'),str) or not lot['batch'].strip() or
        type(qty) is not int or qty<=0 or type(item.get('incoming')) is not int or qty!=item['incoming'] or
        lot.get('asof')!=end or any(r.get('complete') is not False and r.get('batch')==lot['batch'] for r in events)):
        return hold('Сверьте партию и количество в пути на дату отчёта.')
    eta=lot.get('eta')
    series=item.get('history209') or item
    buy=item.get('buy208') or {}
    if buy.get('needed') is None or item.get('conflict209'):
        return hold('Проверьте продажи и наличие за весь период.')
    args=(end,item.get('stock'),series.get('sold'),series.get('days'))
    base=gap(*args,eta)
    if base is None:
        return hold('Уточните свободный остаток и будущую дату доступности партии.')
    gain=buy.get('gain')
    result=dict(**base,eta=eta,asof=end,delay=delay(end,lot.get('promised'),eta),
                loss=lost(base['units'],gain),gain=gain,stock=item['stock'],batch=lot['batch'])
    fast=lot.get('fast')
    if isinstance(fast,str) and fast<eta and base['units']:
        early=gap(*args,fast)
        if early:
            option=express(base['units'],early['units'],qty,gain,lot.get('fee'))
            if option:
                result['express']=dict(option,fee=lot['fee'],eta=fast)
    return result


def alternatives(budget,targets):
    """Only explicit cross-store links and protected surplus; no donor can be reused."""
    options=[]
    used=set()
    for key,risk,link in targets:
        if not risk.get('units'):
            continue
        fast=risk.get('express')
        if fast and fast['worth']:
            options.append(dict(id='fast:'+key,target=key,fee=fast['fee'],net=fast['net']))
        if not link or link.get('confirmed') is not True:
            continue
        donor=link.get('donor')
        if (not donor or donor==key or link.get('target')!=key or
            link.get('asof')!=risk['asof'] or not isinstance(link.get('eta'),str)
            or delay(risk['asof'],risk['first'],link['eta'])!=0):
            continue
        if donor in used:
            return None
        used.add(donor)
        candidate=move(risk['units'],link.get('extra'),risk['gain'],link.get('donorGain'),link.get('fee'))
        if candidate and candidate['net']>0:
            options.append(dict(id='move:'+key,target=key,fee=link['fee'],net=candidate['net']))
    return rescue(budget,options)


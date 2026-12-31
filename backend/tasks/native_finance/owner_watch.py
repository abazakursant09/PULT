"""Only closed, reviewed outcome evidence. Never add overlapping projections."""
from datetime import date, timedelta
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

from . import pilot_impact as calc
from .pilot_capital import _history
from .pilot_report import fingerprint
from .delivery_watch import cents, span, signature


class Goal(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    revision: str = Field(pattern=r'^[a-f0-9]{64}$')
    area: Literal['ads','price','stock','returns']
    target: int = Field(ge=0, le=10**12)
    mode: Literal['start','cancel']


def ad(e):
    campaign, = e['campaigns']
    line, = calc.ads(e)
    spent = calc.number(campaign,'spend')
    amount = cents(line['amount'])
    calc.need(spent>0 and amount is not None and campaign['cutoff']==e['period'].split('/')[1])
    count=len(calc.unique(campaign['purchases']))
    return dict(key=calc.name(campaign,'id'),value=amount,spent=spent,count=count)


def promo(e):
    _,f,_=calc.checked(e)
    calc.need(f['cutoff']==e['period'].split('/')[1])
    price=calc.number(f,'price')
    qty=calc.number(f,'qty')
    kept=qty-calc.number(f,'returned')
    calc.need(price>0 and 0<=kept<=qty and f['gross']==price*qty and f['refunds']==price*(qty-kept))
    # Existing verified terms provide the next price and minimum sales threshold.
    list(calc.scenario(e))
    offer=e['offer']
    unit=offer['price']-(offer['price']*offer['bps']+9999)//10000
    margin=unit-offer['cost']-offer['expenses']-offer['returns']+offer['support']
    return dict(key=calc.name(f,'sku'),value=calc.balance(f)-calc.number(f,'cost'),
                price=price,count=kept,promo=f['promo'],offer=offer['price'],
                threshold=(offer['fixed']+margin-1)//margin if margin>0 else None)


def stock(e):
    batch,=e['batches']
    calc.source(batch)
    sku=calc.name(batch,'sku')
    line,=_history([batch],{sku:dict(localSku=sku)},date.fromisoformat(e['period'].split('/')[1]))
    qty=calc.number(batch,'received')
    left=calc.number(batch,'remaining')
    units=calc.number(batch,'sold')
    calc.need(qty>0 and qty==left+units and batch['closed']>=e['period'].split('/')[0])
    # Unsold inventory is valued at acquisition cost, not booked as lost profit.
    unit=calc.number(batch,'unitCost')
    calc.need(unit*qty==batch['invested'] and calc.number(batch,'control')==batch['netReceipts'])
    return dict(key=sku,value=cents(line['amount']),count=units,locked=left*unit,
                left=left,lot=batch['id'],invested=batch['invested'])


def returns(e):
    list(calc.shipping(e,'returns'))
    rows=calc.unique(e['shipping']['rows'])
    sku=calc.name(e,'sku')
    reason=calc.name(e,'reason')
    calc.need(all(r['sku']==sku for r in rows) and e['shipping']['complete'] is True)
    matched=[]
    for r in rows:
        if r['returned']:
            calc.name(r,'reasonSource')
            if calc.name(r,'reason')==reason:
                matched.append(r)
    return dict(key=sku,reason=reason,count=len(matched),volume=len(rows),
                value=sum(r['direct']+r['back']-r['reversal'] for r in matched))


def verified(binding,owner,extra):
    if not isinstance(extra,dict) or not owner or extra.get('owner')!=owner or extra.get('binding')!=fingerprint(binding):
        return {}
    evidence=extra.get('outcomes')
    if not isinstance(evidence,dict) or len(binding[2])!=2:
        return {}
    result={}
    for area,project in [('ads',ad),('price',promo),('stock',stock),('returns',returns)]:
        try:
            e=evidence[area]
            calc.need(e['period']==binding[2][-1] and e['complete'] is True and e['verified'] is True)
            item=project(e)
            calc.need(all(type(v)!=int or abs(v)<=10**14 for v in item.values()))
            calc.need(type(item['value']) is int and len(item['key'])<=100)
            result[area]=item
        except (ValueError,TypeError,KeyError,AttributeError,ArithmeticError,IndexError):
            continue
    return result


def capture(item, view, docs, files):
    periods=item['periods']
    if len(periods)!=2:
        return
    groups=[[] for _ in periods]
    for doc,book in zip(docs,files):
        if doc['status']=='duplicate':
            continue
        if len(doc.get('periods',[]))!=1 or doc['periods'][0] not in periods:
            return
        groups[periods.index(doc['periods'][0])].append(book)
    if not all(groups):
        return
    item['_anchor']=[signature(g) for g in groups]
    facts=dict(view.get('reviewedMetrics',{}))
    rows=(view.get('adReview') or {}).get('rows',[])
    if 'ads' not in facts and len(rows)==1 and rows[0].get('refs'):
        # No buyout link: distinguish spend from return on advertising.
        amount=cents(rows[0].get('spent'))
        if amount is not None and amount>=0:
            item['adSpend']=amount
    if facts:
        item['metrics']=facts


def update(records,change):
    base=next((r for r in records if r['revision']==change.revision),None)
    if not base or change.area not in base.get('metrics',{}):
        raise ValueError
    goals=base.setdefault('goals',{})
    if change.mode=='cancel':
        if change.area not in goals or base is not records[0]:
            raise ValueError
        del goals[change.area]
    else:
        if base is not records[0] or change.area in goals:
            raise ValueError
        goals[change.area]=change.target
    return {k:v for k,v in base.items() if k not in ('revision','saved')}


def compare(base,cur,area,target):
    first=base['metrics'][area]
    second=cur.get('metrics',{}).get(area)
    if not second:
        return dict(issue='Не хватает подтверждённых данных следующего периода.')
    if not cur.get('_anchor') or cur['_anchor'][0]!=base['_anchor'][1]:
        return dict(issue='Изменён базовый XLSX. Сверьте исходные строки.')
    _,end,days=span(base['periods'][1])
    start,_,length=span(cur['periods'][1])
    if start!=end+timedelta(days=1) or length!=days:
        return dict(issue='Нужны соседние периоды одинаковой длины.')
    if first['key']!=second['key'] or first.get('reason')!=second.get('reason'):
        return dict(issue='Другой SKU, кампания или причина возврата.')
    if area=='price' and first['promo']!=second['promo']:
        return dict(issue='Разные акции. Подтвердите сопоставимость условий.')
    if area=='returns' and first['volume']!=second['volume']:
        return dict(issue='Число позиций изменилось. Нельзя приписывать разницу мере.')
    if area=='stock' and first['lot']==second['lot']:
        return dict(issue='Повтор той же партии не считается результатом.')
    delta=second['value']-first['value']
    if area=='returns':
        delta=-delta
    return dict(delta=delta,gap=delta-target,after=second,period=cur['periods'][1])


def present(records):
    for i,base in enumerate(records):
        for area,target in base.get('goals',{}).items():
            result=dict(issue='Сохраните сверку из базового и следующего периодов.')
            newer=records[:i]
            if any(r['periods']==base['periods'] for r in newer):
                result=dict(issue='База заменена. Проверьте исправленную сверку.')
            else:
                cur=next((r for r in newer if r['periods'][0]==base['periods'][1]),None)
                if cur:
                    result=compare(base,cur,area,target)
            base.setdefault('outcomes',{})[area]=result
    for row in records:
        row.pop('_anchor',None)
    return records


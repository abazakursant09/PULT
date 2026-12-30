"""Local delivery decisions. Never infer an intervention from a difference."""
from datetime import date, timedelta
from hashlib import sha256
import re
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class Change(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    revision: str = Field(pattern=r'^[a-f0-9]{64}$')
    kind: Literal['warehouse', 'pack', 'route', 'confirm', 'cancel']
    target: int = Field(ge=0, le=10**12)
    cost: int = Field(ge=0, le=10**12)
    sku: str = Field(max_length=100)
    observation: str = Field(pattern=r'^(?:[a-f0-9]{64})?$')


def cents(text):
    s = ''.join(str(text).split()).replace('−','-')
    if re.fullmatch(r'[+-]?\d{1,12},\d{2}₽',s):
        return int(s[:-1].replace(',',''))


def signature(files):
    return sha256(''.join(sorted({sha256(f).hexdigest() for f in files})).encode()).hexdigest()


def span(period):
    a,b = map(date.fromisoformat,period.split('/'))
    return a,b,(b-a).days+1


def capture(item, view, docs, files):
    periods = item['periods']
    if len(periods)!=2:
        return
    growth = view.get('logisticsGrowth') or {}
    if item.get('delivery'):
        values=item['delivery']
        basis=[growth.get('comparisonBasis'),(growth.get('total') or growth['rows'][0])['label']]
    elif view.get('comparison') and view['intake']['market']=='ozon':
        values=item['totals'][0][:2]
        basis=['matched',view['comparison']['days']]
    else:
        return
    amounts = [cents(s) for s in values]
    if any(n is None or n<0 for n in amounts):
        return
    checks = []
    for period in periods:
        books = [f for f,d in zip(files,docs) if d['status']=='accepted' and d['periods']==[period]]
        if not books:
            return
        checks.append(signature(books))
    if any(d['status']=='accepted' and len(d['periods'])!=1 for d in docs):
        return
    item['_scope'] = dict(checks=checks,amounts=amounts,basis=basis)
    proof = view.get('skuLogistics') or {}
    period = proof.get('period')
    if period not in (periods[1],periods[1][:7]) or proof.get('unmatched'):
        return
    goods = {}
    for row in proof.get('rows',[]):
        sku = row['sku']
        if not sku or len(sku)>100 or row['status']=='partial' or not row.get('refs') or not row.get('operations'):
            continue
        drag = cents(row.get('drag'))
        if drag is not None and drag>=0:
            goods[signature([sku.encode()])] = [drag,row['operations']]
    item['_scope']['goods'] = goods


def evaluate(base, current):
    plan = base['decision']
    a,b = base['_scope'], current.get('_scope')
    if not b or current['periods'][0]!=base['periods'][1]:
        return 'Добавьте предыдущий базовый период и следующий за ним в одной сверке.'
    if a['checks'][1]!=b['checks'][0] or a['amounts'][1]!=b['amounts'][0] or a['basis']!=b['basis']:
        return 'Изменился исходный комплект или состав расходов. Сверьте строки базового периода.'
    _,end,days = span(base['periods'][1])
    start,_,length = span(current['periods'][1])
    if start!=end+timedelta(days=1) or (days!=length and a['basis'][0]!='matched'):
        return 'Периоды должны идти подряд и содержать одинаковое число дней. Эффект не рассчитан.'
    before,after = b['amounts']
    if plan['sku']:
        key = signature([plan['sku'].encode()])
        left,right = [scope.get('goods',{}).get(key) for scope in (a,b)]
        if not left or not right or left[1]!=right[1]:
            return 'Нужны связанные доставки по тому же SKU и сопоставимое число продаж и возвратов.'
        before,after = left[0],right[0]
    return dict(observation=current['revision'],period=current['periods'][1],before=before,after=after,
                gross=before-after)


def present(records):
    for i,base in enumerate(records):
        if not base.get('decision'):
            continue
        _,end,days = span(base['periods'][1])
        due = str(end+timedelta(days=1))+'/'+str(end+timedelta(days=days))
        if base['periods'][1][:7] == base['periods'][1].split('/')[1][:7] and days>=28:
            from calendar import monthrange
            start=end+timedelta(days=1)
            due=str(start)+'/'+str(start.replace(day=monthrange(start.year,start.month)[1]))
        base['due'] = due
        if any(r['periods']==base['periods'] for r in records[:i]):
            base['hold']='Базовая сверка заменена. Проверьте исправленный комплект и задайте цель заново.'
            continue
        matches = [r for r in records[:i] if r['periods'][0]==base['periods'][1]]
        if not matches:
            base['hold']='Загрузите базовый и следующий периоды вместе и сохраните сверку.'
            continue
        result = evaluate(base,matches[0])
        if isinstance(result,str):
            base['hold']=result
            continue
        base['result']=result
        plan=base['decision']
        if plan.get('confirmed')==result['observation']:
            result['net']=result['gross']-plan['actual']
            result['gap']=result['net']-plan['target']
    return [{**{k:v for k,v in r.items() if k!='_scope'},'eligible':'_scope' in r,
             'days':r['_scope']['basis'][1] if r.get('_scope',{}).get('basis',[None])[0]=='matched' else None}
            for r in records]


def update(records, change):
    base = next((r for r in records if r['revision']==change.revision),None)
    if not base or not base.get('_scope'):
        raise ValueError
    plan=base.get('decision')
    if change.kind=='cancel':
        if not plan or plan.get('confirmed'):
            raise ValueError
        del base['decision']
    elif change.kind=='confirm':
        result=next(r for r in present(records) if r['revision']==change.revision).get('result')
        if not result or result['observation']!=change.observation or plan.get('confirmed')==change.observation:
            raise ValueError
        plan.update(confirmed=change.observation,actual=change.cost)
    else:
        if plan or base is not records[0] or change.observation:
            raise ValueError
        scope=base['_scope']
        limit=scope['amounts'][1]
        if change.sku:
            goods=scope.get('goods',{}).get(signature([change.sku.encode()]))
            if not goods:
                raise ValueError
            limit=goods[0]
        if change.target+change.cost>limit:
            raise ValueError
        base['decision']=dict(kind=change.kind,cost=change.cost,target=change.target,sku=change.sku)
    return {k:v for k,v in base.items() if k not in ('revision','saved','result','hold','due')}


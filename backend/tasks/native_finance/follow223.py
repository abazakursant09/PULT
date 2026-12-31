"""Per-shop analysis. Never treat a return payment as a physical unit."""
from collections import defaultdict
from .sales223 import sales
from .variant223 import variant
from .batch223 import batch
from .complaints223 import complaints
from .limit223 import limit
from .effect223 import effect


def bind(rows,linked,market):
    groups=defaultdict(list)
    for sale in linked:
        groups[sale['sku']].append(sale)
    for r in rows:
        groups[r['sku']].append(dict(kind='return',sku=r['sku'],qty=r['qty'],order=r['order'],
                                     id=r['address'] if market=='ozon' else r['id']))
    verified={sku:sales(group) for sku,group in groups.items()}
    for r in rows:
        counts=verified[r['sku']]
        if counts['sold'] and (market!='wildberries' or counts['sold']==r.get('salesCheck')):
            r['linked223']=counts


def linked_units(rows,units):
    if not units:
        return None
    counts=rows[0].get('linked223')
    if counts and counts['returned']==units and all(r.get('linked223')==counts for r in rows):
        return counts['sold']


def follow(rows,basis,sold,units,cost,profit):
    if not units:
        return {}
    defects,feedback=[],[]
    for row in rows:
        f=row.get('facts223') or {}
        if f.get('ref'):
            defects.append(dict(order=row['order'],batch=f.get('batch'),defect=f.get('defect')))
            feedback.append(dict(order=row['order'],cause=row.get('cause'),complaint=f.get('complaint')))
    hints=[batch(defects),complaints(feedback)]
    variants=basis.get('variants') or []
    if variants and sold and all(isinstance(v,dict) and type(v.get('sold')) is int and
                                 type(v.get('returned')) is int for v in variants):
        if sum(v['sold'] for v in variants)==sold and sum(v['returned'] for v in variants)==units:
            hints.append(variant(variants))
    result=dict(hints=list(filter(None,hints)),sold=sold)
    if not sold or not basis.get('comparable') or not basis.get('measureRef'):
        return result
    before=rows[0].get('prior223')
    if not before or before.get('sold')!=basis.get('baseSold') or before.get('returned')!=basis.get('baseReturned'):
        return result
    after=dict(sold=sold,returned=units,cost=cost,profit=profit)
    expense=basis.get('expense')
    if type(expense) is not int or expense<0 or any(type(before.get(k)) is not int for k in ('sold','returned','cost')):
        return result
    if not (0<=before['returned']<=before['sold'] and before['sold']>0 and before['cost']>=0):
        return result
    budget=limit(before['cost'],before['sold'],cost,sold)
    if budget['gross'] is None:
        return result
    change=effect(before,after,expense)
    return dict(result,cap=budget['cap'],gross=budget['gross'],expense=expense,
                net=change['net'],delta=change['delta'],source=basis['measureRef'])


def previous(db,channel,periods,proofs,market,store):
    import json
    from datetime import date,timedelta
    from .returns219 import project
    if not proofs or not db.execute("SELECT 1 FROM sqlite_master WHERE name='return_windows221'").fetchone():
        return {}
    def span(keys):
        pairs=[tuple(map(date.fromisoformat,key.split('/'))) for key in sorted(keys)]
        if not pairs or any(len(p)!=2 or p[1]<p[0] for p in pairs):
            return None
        if any(a[1]+timedelta(days=1)!=b[0] for a,b in zip(pairs,pairs[1:])):
            return None
        return pairs[0][0],pairs[-1][1]
    matches=[]
    try:
        now=span(periods)
        if not now:
            return {}
        for key,payload in db.execute("SELECT period,payload FROM return_windows221 WHERE channel=?",(channel,)):
            old=span(json.loads(key))
            if old and old[1]+timedelta(days=1)==now[0] and old[1]-old[0]==now[1]-now[0]:
                matches.append(payload)
    except ValueError:
        return {}
    if len(matches)!=1:
        return {}
    rows=json.loads(matches[0])
    if not rows or any(not r.get('ref') or not r.get('label') for r in rows):
        return {}
    summary=project(rows,proofs,market,store)
    return {r['sku']:r['confirmed223'] for r in summary['prevention'] if not r['blocked']}


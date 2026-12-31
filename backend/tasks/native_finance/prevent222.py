"""Per-store SKU analysis. No inference of sales cohorts from refund postings."""
from collections import defaultdict
from .actions222 import actions
from .cause222 import cause
from .rate222 import rate
from .loss222 import loss
from .scenario222 import scenario
from .margin222 import margin


def report(items):
    groups=defaultdict(list)
    for item in items:
        if item.get('sku'):
            groups[item['sku']].append(item)
    results=[]
    for sku,rows in groups.items():
        keys=[r.get('order') for r in rows]
        blocked=(not all(keys) or len(set(keys))!=len(keys)
                 or any(r['status']=='hold' or not r.get('address') for r in rows))
        units=sum(r['qty'] for r in rows) if not blocked and all(
            type(r.get('qty')) is int and r['qty']>0 for r in rows) else None
        evidence=[r['basis222'] for r in rows if r.get('basis222')]
        basis={}
        if units and len(evidence)==1:
            b=evidence[0]
            if (b.get('comparable') is True and b.get('source') and
                    sorted(b.get('addresses',[]))==sorted(r['address'] for r in rows)):
                basis=b
        from .follow223 import follow,linked_units
        sold=linked_units(rows,units)
        if any(r.get('salesConflict') for r in rows) or (sold is not None and basis.get('sold',sold)!=sold):
            basis={}
            sold=None
            blocked=True
            units=None
        freq=rate(sold if sold is not None else basis.get('sold'),units,basis.get('baseSold'),basis.get('baseReturned'))
        costs=loss(rows) if not blocked else dict(total=None,known=None,avoidable=None)
        causes=cause(rows) if not blocked else dict(top=None,count=0)
        before=basis.get('before') if basis.get('excludesReturns') is True else None
        impact=margin(before,costs['total'])
        saving=scenario(costs['avoidable'],units,1,0)
        from .quality224 import quality
        inspection=quality(rows,blocked)
        snapshots=inspection.pop('snapshots') if inspection else []
        results.append(dict(sku=sku,blocked=blocked,cases=None if blocked else len(rows),
                            units=units,top=causes['top'],count=causes['count'],
                            total=costs['total'],known=costs['known'],alert=freq['alert'],
                            bps=freq['bps'],baseBps=freq['baseBps'],note=freq['note'],
                            turned=impact['turned'],after=impact['after'],net=saving['net'],
                            quality=inspection,
                            confirmed223=dict(sold=sold,returned=units,cost=costs['avoidable'],profit=impact['after'],inspections=snapshots),
                            follow=follow(rows,basis,sold,units,costs['avoidable'],impact['after']),
                            refs=[r['ref'] for r in rows[:3]],source=basis.get('source')))
    return actions(results)


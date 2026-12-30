"""One store. No write-back. Avoided storage must be net of storage during clearance."""
from datetime import date
from collections import defaultdict
from .pick206 import pick
from .speed206 import speed
from .offer206 import offer
from .cash206 import cash
from .allocate206 import allocate
from .review206 import review


def suggest(report, store, terms, samples):
    """Terms scoped to the next window; do not borrow prices from another SKU."""
    if not isinstance(store,str) or not store.strip():
        return []
    out=[]
    for row in pick(report['items']):
        key=dict(store=store, market=row['market'], sku=row['sku'])
        match=[t for t in terms if all(t.get(k)==v for k,v in key.items())]
        if len(match)!=1:
            continue
        t=match[0]
        try:
            start,end=date.fromisoformat(t['start']),date.fromisoformat(t['end'])
            if not date.fromisoformat(report['end'])<start<=end:
                continue
        except (ValueError,TypeError,KeyError):
            continue
        groups=defaultdict(list)
        for sample in samples:
            if (all(sample.get(k)==v for k,v in key.items()) and sample.get('promo')==t.get('promo')
                    and type(sample.get('price')) is int):
                groups[sample['price']].append(sample)
        qty=row['extra']
        durations={}
        for price,history in groups.items():
            days=speed(qty,history)
            if (days and days<=(end-start).days+1 and
                    all(date.fromisoformat(s['start']).toordinal()+s['days']<=start.toordinal() for s in history)):
                durations[price]=days
        deal=offer(qty,t.get('price'),row['cost'],t.get('bps'),t.get('variable'),t.get('storage'),list(durations))
        if deal:
            out.append(dict(**key,**deal,start=start.isoformat(),end=end.isoformat(),qty=qty,
                            days=durations[deal['price']],inventory=qty*row['cost']))
    return sorted(out,key=lambda r:(-r['delta'],r['sku']))


def settle(plan, actual, *, free, reserve, committed, settled, options):
    """Explicitly received cash only. Never count either expected or actual profit as cash."""
    result=review(plan,actual)
    if result is None:
        return None
    funds=cash(free,reserve,settled,committed)
    if funds is None:
        return dict(result=result,funds=None,purchase=None)
    return dict(result=result,funds=funds,purchase=allocate(funds['released'],options))

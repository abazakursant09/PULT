"""Match trusted case evidence to immutable XLSX bytes, never to row position alone."""
from collections import Counter


def bind(plans,checks):
    # lossLinks218 is an optional, operator-verified list in the account archive.
    # Uploads cannot create this mapping or nominate a target lot.
    candidates=(checks or {}).get('evidence',[])
    by_address={e['address']:e for e in candidates}
    multiplicity=Counter(e['address'] for e in candidates)
    links=[x for p in plans for x in p.get('lossLinks218',[])]
    addresses=Counter(x.get('address') for x in links)
    operations=Counter(x.get('id') for x in links)
    results={}
    for p in plans:
        key=p['sku'],p['batch']
        events=[]
        for x in p.get('lossLinks218',[]):
            addr=x.get('address')
            row=by_address.get(addr)
            if (not row or multiplicity[addr]!=1 or addresses[addr]!=1 or operations[x.get('id')]!=1
                    or not x.get('proof') or not x.get('id') or row['kind']!=x.get('kind')
                    or row['kind'] not in ('payment','reversal') or row['sku']!=p['sku']
                    or (row['kind']=='reversal' and not x.get('parent'))):
                events=None
                break
            event={k:p[k] for k in ('market','store','sku','batch')}
            event.update(id=x['id'],kind=row['kind'],amount=row['amount'],ref=row['ref'])
            if row['kind']=='reversal':
                event['parent']=x['parent']
            events.append(event)
        results[key]=events
    return results

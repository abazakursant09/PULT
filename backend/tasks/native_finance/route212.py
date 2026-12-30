"""Evaluate confirmed, store-scoped transport quotes from the same observation."""
import json
from .protect212 import protect
from .source212 import source
from .choices212 import choices


def compare(risk, events, market, store, sku):
    if not risk.get('units'):
        return []
    pending=[r for r in events if r.get('complete') is False and r.get('batch')==risk['batch']]
    if not pending or any(row!=pending[0] for row in pending):
        return []
    lot=pending[0]
    routes=lot.get('routes') or []
    candidates={}
    for route in routes:
        if not isinstance(route,dict) or route.get('matched') is not True:
            continue
        donor=tuple(route.get(k) for k in ('market','store','warehouse','sku'))
        if (not all(isinstance(s,str) and s.strip()==s and s for s in donor)
                or donor[0] not in ('wildberries','ozon','yandex')
                or donor[:2]==(market,store)
                or (route.get('targetMarket'),route.get('targetStore'),route.get('targetSku'),
                    route.get('batch'))!=(market,store,sku,risk['batch'])):
            continue
        if donor in candidates and candidates[donor]!=route:
            candidates[donor]=None
        else:
            candidates[donor]=route
    moves=[]
    for donor,r in candidates.items():
        if not r:
            continue
        extra=protect(r.get('stock'),r.get('demand'),r.get('safety'),r.get('committed'))
        if not extra:
            continue
        name={'wildberries':'WB','ozon':'Ozon','yandex':'ЯМ'}[donor[0]]
        quote=dict(r,donor=json.dumps(donor,ensure_ascii=False),label=name+' · '+donor[2])
        option=source(risk,quote,extra)
        if option:
            moves.append(option)
    ranked=choices(risk,moves)
    losses={m['donor']:m['donor_loss'] for m in moves}
    for option in ranked:
        if option['kind']=='move':
            option['donor_loss']=losses[option['donor']]
    return ranked


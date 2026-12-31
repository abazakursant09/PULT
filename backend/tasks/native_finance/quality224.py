"""Quality evidence comes from independently bound inspection records, not refund amounts."""
from .supplier224 import supplier
from .lots224 import lots
from .point224 import point
from .choice224 import choice
from .claim224 import claim
from .control224 import control


def text(v):
    return isinstance(v,str) and 0<len(v)<=120 and v.strip()==v


def money(v):
    return type(v) is int and 0<=v<2**53


def quality(rows,blocked):
    if blocked:
        return None
    records={}
    for row in rows:
        facts=row.get('facts223') or {}
        q=facts.get('quality224')
        if not q:
            continue
        if (not isinstance(q,dict) or q.get('closed') is not True
                or not isinstance(q.get('orders'),list)
                or not all(text(q.get(k)) for k in ('supplier','batch','method','receipt','act'))
                or q['batch']!=facts.get('batch') or q.get('sku')!=row['sku']
                or not text(facts.get('ref')) or row['order'] not in (q.get('orders') or [])
                or not all(text(o) for o in q['orders'])
                or not money(q.get('inspected')) or not q['inspected']
                or not money(q.get('defects')) or q['defects']>q['inspected']):
            return None
        if records.setdefault(q['batch'],q)!=q:
            return None
    if not records:
        return None
    if len({r['act'] for r in records.values()})!=len(records):
        return None
    for batch,q in records.items():
        observed=[r['order'] for r in rows if (r.get('facts223') or {}).get('batch')==batch]
        if sorted(observed)!=sorted(q['orders']):
            return None
    previous=(rows[0].get('prior223') or {}).get('inspections',[])
    snapshots=[]
    cards=[]
    for q in records.values():
        gross,received=q.get('loss'),q.get('received')
        valid=(money(gross) and money(received) and received<=gross and text(q.get('lossRef'))
               and text(q.get('paymentRef')) and (q['defects']>0 or gross==0))
        net=gross-received if valid else None
        snap={k:q[k] for k in ('batch','supplier','method','inspected','defects','act')}
        snap['loss']=net
        snapshots.append(snap)
        item=dict(snap,point=point(q['inspected'],q['defects'],net),receipt=q['receipt'],
                  gross=gross if valid else None,received=received if valid else None)
        if valid and text(q.get('contract')) and q.get('responsible')==q['supplier']:
            item['claim']=claim(gross,q.get('eligible'),received)['amount']
            item['contract']=q['contract']
            item['eligible']=q.get('eligible') if money(q.get('eligible')) else None
        options=q.get('options')
        if (valid and text(q.get('scenarioRef')) and isinstance(options,list) and len(options)==3
                and all(isinstance(o,dict) and text(o.get('name')) and money(o.get('saved'))
                        and o['saved']<=net and money(o.get('cost')) for o in options)
                and {o['name'] for o in options}=={'Проверка','Переупаковка','Смена поставщика'}):
            item['choice']=choice(options)
            item['options']=options
            item['scenarioRef']=q['scenarioRef']
        prior=[p for p in previous if p['method']==q['method'] and p['supplier']==q['supplier']
               and p['batch']!=q['batch'] and p['act']!=q['act']]
        if len(prior)==1 and len(records)==1 and text(q.get('expenseRef')) and money(q.get('expense')):
            item['effect']=control(prior[0],snap,q['expense'])['net']
            item['expense']=q['expense']
        cards.append(item)
    pool=snapshots+[p for p in previous if p['batch'] not in records and p['act'] not in {s['act'] for s in snapshots}]
    comparable=pool if len({p['method'] for p in pool})==1 else []
    return dict(cards=cards,snapshots=snapshots,comparison=lots(comparable),signal=supplier(comparable))


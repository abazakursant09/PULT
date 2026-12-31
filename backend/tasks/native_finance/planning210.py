"""Calendar projections use the same admitted channel as the stock report."""
from collections import defaultdict
import json
from .lead210 import lead
from .due210 import due
from .schedule210 import schedule
from .results210 import results
from .learn213 import ingest, learn
from .selection214 import selection
from .totals214 import totals
from .trust214 import trust
from .proof214 import proof


def replace_events(db,channel,market,store,events):
    """Replace one complete, scoped batch register, not incremental quantities."""
    if not channel or any((r['market'],r['store'])!=(market,store) for r in events):
        raise ValueError('store mismatch')
    ingest(db,channel,events)
    db.execute('CREATE TABLE IF NOT EXISTS transit210(channel TEXT PRIMARY KEY,payload TEXT NOT NULL)')
    db.execute('INSERT OR REPLACE INTO transit210 VALUES (?,?)',(channel,json.dumps(events)))


def prepare(db,channel,market,store,report):
    groups=defaultdict(list)
    if db.execute("SELECT 1 FROM sqlite_master WHERE name='transit210' AND type='table'").fetchone():
        record=db.execute('SELECT payload FROM transit210 WHERE channel=?',(channel,)).fetchone()
        if record:
            for event in json.loads(record[0]):
                groups[event['sku']].append(event)
    evidence={}
    for item in report['items']:
        sku=item['sku']
        proof=lead(groups[sku],market,store,sku,report['end'])
        proof['events']=groups[sku]
        item['lead']=proof['days']
        evidence[sku]=proof
    return evidence


def project(db,channel,market,store,report,evidence):
    from .risk211 import forecast
    risks={}
    timings={}
    orders=[]
    for item in report['items']:
        sku=item['sku']
        proof=evidence[sku]
        risk=forecast(item,report['end'],proof['events'])
        if risk is not None:
            from .route212 import compare
            risk['choices']=compare(risk,proof['events'],market,store,sku)
            risks[sku]=risk
        buy=item.get('buy208') or {}
        # A regular order with no proven early arrival cannot also claim the
        # sales in the pre-delivery gap. Reserve those units for rescue only.
        if risk and risk.get('units') and buy.get('limit'):
            overlap=min(buy['limit'],risk['units'])
            buy=dict(buy,limit=buy['limit']-overlap,
                     reason=f"Из обычной закупки исключены {overlap} шт. спроса до поступления. "+buy['reason'])
            item['buy208']=buy
        series=item.get('history209') or {}
        reason=proof['reason']
        if not reason and buy.get('needed') is None:
            reason='Нужны продажи в штуках и полная история наличия.'
        if not reason and series.get('buffer') is None:
            reason='Для страхового запаса нужны три полных периода с наличием.'
        if reason:
            t=dict(order=None,arrival=None,reason=reason)
        else:
            t=due(report['end'],item['stock'],series['sold'],series['days'],
                  proof['days'],series['buffer'],item.get('incoming'))
            t['reason']=t['reason'].removeprefix('HOLD: ')
        timings[sku]=dict(t,lead=proof['days'],count=proof['count'])
        if buy.get('limit'):
            orders.append(dict(market=market,store=store,sku=sku,order=t['order'],
                               reason=t['reason'],qty=buy['limit'],cost=item['cost']))
    history=learn(db,channel,market,store,report['end'],risks)
    from .actions215 import reconcile
    journal=reconcile(history,market,store,evidence,report.get('actions215'),report['end'])
    samples=defaultdict(list)
    for item in history:
        sku=item['sku']
        if item['status']=='ok' and risks.get(sku,{}).get('batch')!=item['batch']:
            samples[sku,item['decision']].append(item)
        if item['status']!='ok':
            arrivals=[e for e in evidence.get(sku,{}).get('events',[])
                      if not isinstance(e.get('available'),str) or e['available']<=report['end']]
            item['arrival']=proof(dict(item,market=market,store=store),arrivals)
    ratings={k:trust(v) for k,v in samples.items()}
    for sku,risk in risks.items():
        for index,q in enumerate(risk['choices']):
            scope=dict(market=market,store=store,sku=sku,batch=risk['batch'],index=index,
                       start=report['end'],deadline=q['eta'],end=risk['eta'])
            q['snapshot']=selection(scope,risk['choices'])
            q['trust']=ratings.get((sku,q['kind']),trust([]))
    return dict(timing=timings,risks=risks,limits=schedule(orders),results=results(db,channel,market,store),
                learning=history,totals214=totals(history),journal215=journal,
                checks214=[dict(sku=r['sku'],**r['check214']) for r in report['items'] if r.get('check214')])


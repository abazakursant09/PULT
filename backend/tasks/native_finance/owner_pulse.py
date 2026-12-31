"""Store-scoped, read-only dashboard projections over opted-in XLSX snapshots."""
from contextlib import closing
from datetime import timedelta
from hashlib import sha256
from pathlib import Path
import json
import sqlite3

from .delivery_watch import cents,span


def extract(view,item):
    # Keep one coherent basis per series. Never add nested expense breakdowns.
    lines=[]
    def add(key,title,before,after,basis,refs):
        if refs and all(type(n) is int and 0<=n<=10**14 for n in (before,after)):
            lines.append(dict(key=key,title=title,before=before,after=after,
                              basis=basis,ref='; '.join(str(s)[:180] for s in refs[:4])))
    scope=item.get('_scope')
    if scope:
        g=view['logisticsGrowth']
        ref=(g.get('total') or next(iter(g['rows']),{})).get('refs')
        if scope['basis'][0]=='matched':
            ref=view['comparison'].get('deliveryRefs',[])
            if len(ref)!=2:
                ref=[]
        add('delivery','Доставка',*scope['amounts'],scope['basis'],ref)
    ads=view.get('adReview') or {}
    pair=view.get('comparison') or {}
    net=pair.get('ads') or {}
    if not ads.get('rows') and net.get('before') is not None and net.get('spend') is not None:
        refs=net.get('refs',[])
        if len(refs)==2 and all(refs):
            add('ads:net','Реклама после зачислений',int(net['before']),int(net['spend']),
                ['matched',pair['days']],[f'{period} · строки '+', '.join(map(str,indices[:4]))
                                        for period,indices in zip(pair['dates'],refs)])
    for r in ads.get('rows',[]):
        if r.get('label'):
            key=sha256(json.dumps([r['label'],r.get('sku')]).encode()).hexdigest()
            add('ads:'+key,r['label'][:140],cents(r.get('previous')),cents(r.get('spent')),
                [ads.get('comparisonBasis'),r.get('sku')],r.get('refs'))
    from collections import Counter
    counts=Counter(r['key'] for r in lines)
    unique=[r for r in lines if counts[r['key']]==1]
    return sorted(unique,key=lambda r:r['before']-r['after'])[:20]


def compact_pair(documents):
    """Matched weeks and charge totals, never source rows, file names or order IDs."""
    if not documents or len(documents)!=2:
        return None
    days=min(doc['days'] for doc in documents)
    if not 1<=days<=31:
        return None
    result=[]
    for doc in documents:
        buckets={}
        for day,label,sku,qty,cents,_,article,name in doc['result']:
            if not 1<=day<=days:
                continue
            start=1+7*((day-1)//7) if qty else 1
            key=(start,label,sku,article,name)
            row=buckets.setdefault(key,[start,label,sku,0,0,None,article,name,0])
            row[3]+=qty
            row[4]+=cents
            row[8]+=1
        result.append(dict(month=doc['month'],days=days,result=list(buckets.values())))
    return result if len(json.dumps(result,ensure_ascii=False).encode())<=2000000 else None


def store_checks(db,channel,revision,item,view):
    # A single statement may support a check but never a comparison.
    # Keep its own period, never attach the results to a different month.
    if view.get('insights'):
        report=view.get('signals',{}).get('portfolio')
        if report and db.execute("SELECT 1 FROM sqlite_master WHERE name='demand209' AND type='table'").fetchone():
            saved=db.execute("SELECT revision FROM demand209 WHERE channel=? AND start=? AND end=?",
                             (channel,report['start'],report['end'])).fetchone()
            if saved and saved[0]!=revision:
                return
        db.execute("CREATE TABLE IF NOT EXISTS last_checks(channel TEXT PRIMARY KEY, payload TEXT NOT NULL)")
        from .ledger221 import compare
        current=compare(db,channel,item['periods'],view.get('returns219'))
        db.execute("INSERT OR REPLACE INTO last_checks VALUES(?,?)",(channel,json.dumps(
            dict(periods=item['periods'],revision=revision,insights=view['insights'],
                 signals=view.get('signals',{}),losses218=view.get('losses218'),
                 returns219=current,
                 forms=_forms(item['periods'],view)))))

def _forms(periods,view):
    return {period:sorted({name for doc in (view.get('documentReview') or {}).get('documents',[])
        if doc.get('status')=='accepted' and period in doc['periods']
        for name in doc.get('form','').split(' + ') if name}) for period in periods}

def _verified_latest(market, periods, view, basis):
    """Only supersede the legacy SKU fallback with complete, reconciled evidence."""
    if market not in ('wildberries', 'yandex') or len(periods) != 2:
        return False
    latest = periods[-1]
    audit = view.get('itemAudit') or {}
    owner = audit.get('owner') or {}
    expected = periods[0][:10] + '/' + latest[-10:] if market == 'wildberries' else latest[:7]
    if (owner.get('covered') is not True or owner.get('shared') != '0'
            or owner.get('gaps') != [] or owner.get('period') != expected
            or basis.get('period') != expected):
        return False
    rows = [r for r in view.get('native81', []) if r.get('period') == latest]
    by_sku = {r.get('sku'): r for r in rows}
    if not rows or len(rows) != len(by_sku):
        return False
    items = view.get('items66') or []
    for group in (items, basis.get('rows') or [], audit.get('items') or []):
        if len(group) != len(rows) or {r.get('sku') for r in group} != set(by_sku):
            return False
    if any(r.get('limited') is not False for r in audit['items']):
        return False
    for item in items:
        sku = item['sku']
        row = by_sku[sku]
        if (not sku or item.get('period') != latest or item.get('complete') is not True
                or item.get('missing') != [] or not item.get('refs') or not row.get('refs')
                or item.get('hasReturns') or row.get('refunds') != 0
                or type(item.get('amount')) is not int or item['amount'] != row.get('net')
                or type(item.get('qty')) is not int or item['qty'] <= 0
                or type(item.get('sales')) is not int or item['sales'] < 0):
            return False
        # Market payment rows do not prove units. Only a reconciled order can.
        for key in ('qty', 'sales'):
            if market == 'yandex' and row.get(key) is None:
                continue
            if row.get(key) != item[key]:
                return False
    return True


def store(db,channel,revision,item,view,*,market=None):
    from .demand209 import remember
    remember(db,channel,revision,view.get('signals',{}).get('portfolio'))
    store_checks(db,channel,revision,item,view)
    if len(item['periods'])!=2:
        return
    db.execute("""CREATE TABLE IF NOT EXISTS trends_v1(
      channel TEXT, period TEXT, revision TEXT, payload TEXT, PRIMARY KEY(channel,period))""")
    periods=item['periods']
    data=dict(periods=periods,lines=extract(view,item),checks=item.get('_anchor'),metrics=item.get('metrics',{}))
    delivery=view.get('logisticsGrowth') or {}
    basis=view.get('skuBasis') or {}
    data['forms']=_forms(periods,view)
    if market:
        from .source350 import project
        data['source350']=project(market,view)
    data['coverage']=view.get('coverage',[])
    data['itemAudit']=view.get('itemAudit')
    data['items66']=view.get('items66',[])
    data['native81']=view.get('native81',[])
    if view.get('returns75'):
        data['returns75']=view['returns75']
    if view.get('quality76'):
        data['quality76']=view['quality76']
    if view.get('suppliers77'):
        data['suppliers77']=view['suppliers77']
    if view.get('plan78'):
        data['plan78']=view['plan78']
    if view.get('business79'):
        data['business79']=view['business79']
    if view.get('business80'):
        from .business80 import accumulate
        previous=db.execute('SELECT payload FROM trends_v1 WHERE channel=? AND period<=? ORDER BY period DESC LIMIT 1',
                            (channel,periods[-1])).fetchone()
        data['business80']=accumulate(json.loads(previous[0]).get('business80') if previous else None,view['business80'])
    if view.get('returns74'):
        data['returns74']=view['returns74']
    for field in ('skuDiscountEffect','campaignContribution','routes256','quality247'):
        if view.get(field):
            data[field]=view[field]
    if view.get('insights'):
        data['insights']=view['insights']
    data['sourceNotes']={k:v[:750] for k,v in (
        ('delivery',delivery.get('note')),('action',delivery.get('emptyAction')),
        ('missing',basis.get('note') if not basis.get('rows') else None)
    ) if isinstance(v,str) and v.strip()}
    compact=compact_pair((view.get('comparison') or {}).get('reference388'))
    if compact:
        data['analysisPair']=compact
    if view.get('profitBasis'):
        data['profitBasis']=view['profitBasis']
    elif (view.get('comparison') or {}).get('bookedSku'):
        data['profitBasis']=view['comparison']['bookedSku']
    else:
        partial=view.get('skuBasis') or {}
        intake = view.get('intake') or {}
        verified = (intake.get('market') == market and intake.get('periods') == list(periods)
                    and _verified_latest(market, periods, view, partial))
        if partial.get('period') and partial.get('rows') and not verified:
            data['partial']=dict(period=partial['period'],rows=[
                dict({key:r[key] for key in ('sku','realization','realizationLabel','missing')},
                     refs=r['refs'][:4],parts=r.get('realizationParts'))
                for r in partial['rows'] if r.get('refs')])
    db.execute('INSERT OR REPLACE INTO trends_v1 VALUES(?,?,?,?)',
               (channel,periods[-1],revision,json.dumps(data)))
    db.execute("""DELETE FROM trends_v1 WHERE channel=? AND period NOT IN
      (SELECT period FROM trends_v1 WHERE channel=? ORDER BY period DESC LIMIT 52)""",(channel,channel))


def digest(db,channel,*,market=None):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='trends_v1'").fetchone():
        return None
    windows=[dict(revision=r,**json.loads(raw)) for r,raw in db.execute(
        'SELECT revision,payload FROM trends_v1 WHERE channel=? ORDER BY period DESC LIMIT 52',(channel,))]
    if not windows:
        return None
    def comparable(w,line):
        _,end,days=span(w['periods'][0])
        start,_,length=span(w['periods'][1])
        return start==end+timedelta(days=1) and (days==length or line['basis'][0]=='matched')
    latest=windows[0]
    # Older revisions persisted the legacy warning even for fully matched rows.
    # Re-evaluate only this channel's latest snapshot, never combining windows.
    partial = latest.get('partial')
    if partial and market in ('wildberries', 'yandex'):
        periods = latest['periods']
        if _verified_latest(market, periods, latest, partial):
            partial = None
    from .native81 import timeline
    for line in latest['lines']:
        line['times']=0
        points=[]
        newer=None
        for w in windows:
            row=next((x for x in w['lines'] if x['key']==line['key']),None)
            if not row or row['basis']!=line['basis'] or not comparable(w,row):
                break
            if newer and (not newer['checks'] or not w['checks'] or newer['checks'][0]!=w['checks'][1]
                          or w['periods'][1]!=newer['periods'][0] or row['after']!=points[-1]['before']):
                break
            points.append(dict(period=w['periods'][1],before=row['before'],after=row['after']))
            newer=w
        line['points']=points
        if len(points)>1 and points[1]['after']>points[1]['before']:
            line['followUp']=dict(period=points[1]['period'],change=points[0]['after']-points[1]['after'],
                                  baseline=points[1]['before'],previous=points[1]['after'])
        for pair in points:
            if pair['after']<=pair['before']:
                break
            line['times']+=1
        if line['times']:
            # A benchmark, not a forecast of savings or the seller's profit.
            line['benchmark']=line['after']-line['before']
    latest['lines'].sort(key=lambda x:(-x.get('benchmark',0),-x['times']))
    from .owner_watch import compare
    suggestions={}
    for area in latest.get('metrics',{}):
        losses=[]
        for cur,base in zip(windows,windows[1:]):
            if not base.get('checks') or area not in base.get('metrics',{}) or cur['periods'][0]!=base['periods'][1]:
                break
            result=compare(dict(base,_anchor=base['checks']),dict(cur,_anchor=cur['checks']),area,0)
            if 'issue' in result or result['delta']>=0:
                break
            losses.append(-result['delta'])
        if losses:
            suggestions[area]=dict(target=losses[0],times=len(losses))
    from .archive253 import series
    # Only use dated, saved SKU facts from this store. A corrected pair supersedes
    # the older report for its comparison period; never add both versions.
    history = {}
    for window in reversed(windows):
        for item in window.get('items66', []):
            for record in (item.get('previous67'), item):
                if not record or record['period'] >= latest['periods'][1]:
                    continue
                if record['period'] not in window['periods']:
                    continue
                history.setdefault(record['sku'], {})[record['period']] = {
                    k: record.get(k) for k in ('period','qty','amount','sales','ads','complete','hasReturns')}
    for item in latest.get('items66', []):
        values=history.get(item['sku'], {})
        item['past70']=[values[p] for p in sorted(values) if values[p]['complete']]
    return dict(periods=latest['periods'],revision=latest['revision'],count=len(windows),
                archive253=series(db,channel,latest),
                source350=latest.get('source350',[]),
                items66=latest.get('items66',[]),
                returns74=latest.get('returns74',[]),
                returns75=latest.get('returns75'),
                quality76=latest.get('quality76'),
                suppliers77=latest.get('suppliers77'),
                plan78=latest.get('plan78'),
                business79=latest.get('business79'),
                business80=latest.get('business80'),
                native81=timeline(windows),
                insights=latest.get('insights',{}),
                lines=latest['lines'],suggestions=suggestions,profitBasis=latest.get('profitBasis'),
                partial=partial,analysisPair=latest.get('analysisPair'),
                **{k:latest[k] for k in ('skuDiscountEffect','campaignContribution','routes256','quality247') if k in latest},
                sourceNotes=latest.get('sourceNotes',{}),forms=latest.get('forms',{}),coverage=latest.get('coverage',[]),itemAudit=latest.get('itemAudit'))


def overview(filename,shops,uid):
    path=Path(filename)
    if not path.is_absolute() or not path.is_file():
        return []
    out=[]
    scopes={}
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True,timeout=1)) as db:
        for shop in shops:
            # Existing four-field callers supply a real XLSX store ID. The
            # dashboard can additionally supply a history-only cabinet binding.
            if len(shop) == 4:
                key,label,market,external = shop
                identity = external
            else:
                key,label,market,external,identity = shop
            channel=sha256(json.dumps((uid,key,market,identity),sort_keys=True).encode()).hexdigest()
            data=digest(db,channel,market=market)
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='last_checks'").fetchone():
                saved_checks=db.execute("SELECT payload FROM last_checks WHERE channel=?",(channel,)).fetchone()
                if saved_checks:
                    check=json.loads(saved_checks[0])
                    if not data:
                        data=dict(**check,count=0,lines=[],suggestions={},coverage=[])
                    else:
                        data['insights']=check['insights']
                        data['signals']=check.get('signals',{})
                        data['losses218']=check.get('losses218')
                        data['returns219']=check.get('returns219')
                        if check['revision']!=data['revision']:
                            data['insightPeriods']=check['periods']
            if data:
                refunds=data.pop('returns219',None)
                if external and refunds and not data.get('insightPeriods'):
                    from .returns219 import project as returns_project, lookup
                    from .follow223 import previous
                    proofs=lookup(db,channel)
                    prior=previous(db,channel,check['periods'],proofs,market,external)
                    data['returns219']=returns_project(refunds,proofs,market,external,prior)
                from .receipt216 import report as receipts216
                data['receipts216']=receipts216(db,channel,market,external) if external else []
                if data['receipts216']:
                    from .recovery217 import attach
                    attach(db,channel,market,external,data['receipts216'],
                           None if data.get('insightPeriods') else data.get('losses218'))
                if data.get('losses218'):
                    data['losses218'].pop('evidence',None)
                    if data.get('insightPeriods'):
                        data.pop('losses218')
                from .seller_memory import read_memory
                memory=read_memory(db,channel)
                if memory['version']:
                    data['memory']=memory
                    if not data.get('insightPeriods'):
                        from .history203 import value_stock
                        value_stock(data.get('signals',{}).get('turnover'),data.get('revision'),memory.get('prices',[]))
                portfolio=data.get('signals',{}).get('portfolio')
                if portfolio and not data.get('insightPeriods'):
                    from .portfolio204 import reprice
                    profile=None
                    if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='profile_snapshot'").fetchone():
                        saved=db.execute("SELECT s.payload,p.version FROM seller_profile s JOIN profile_snapshot p USING(channel) WHERE channel=? AND revision=?",
                                         (channel,data['revision'])).fetchone()
                        if saved and json.loads(saved[0])['version']==saved[1]:
                            profile=json.loads(saved[0])
                    reprice(portfolio,data['revision'],memory.get('prices',[]),profile)
                audit=data.get('itemAudit') or {}
                if market=='wildberries' and audit.get('owner'):
                    # Promotion can already be part of withholdings. Don't subtract it twice.
                    if any(('продвиж' in l['title'].lower() or 'реклам' in l['title'].lower())
                           and (l['before'] or l['after']) for l in data['lines']):
                        audit['owner']['gaps'].append('входит ли продвижение в удержания WB')
                if audit.get('returns'):
                    from .seller_memory import historical_returns
                    audit['notes'].extend(historical_returns(audit.pop('returns'),memory['prices']))
            if data and db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='product_groups'").fetchone():
                saved=db.execute("SELECT version,names FROM product_groups WHERE channel=?",(channel,)).fetchone()
                if saved:
                    data['productGroups']=dict(version=saved[0],names=json.loads(saved[1]))
            if data and memory.get('version'):
                from .profit205 import attach
                attach(data, memory, db, channel, market)
            if data and not data.get('insightPeriods'):
                from .buy208 import enrich
                from .demand209 import restore
                from .planning210 import prepare, project
                proof=prepare(db,channel,market,external,portfolio) if external and portfolio else None
                restore(db,channel,portfolio,data.get('revision'))
                enrich(data, data.get('memory') or {})
                from .procurement225 import load as purchase_plans
                if external:
                    scopes[channel]=(market,external,data.get('revision'))
                    plans=purchase_plans(db,channel,data.get('revision'),market,external)
                    if plans:
                        data['purchase225']=plans
                    if portfolio:
                        data['calendar210']=project(db,channel,market,external,portfolio,proof)
            if data and (data.get('purchase225') or data['lines'] or data['suggestions'] or data.get('profitBasis') or data.get('partial') or data.get('analysisPair') or data.get('losses218') or data.get('receipts216') or data.get('returns219')
                         or any(r['status']=='ok' for group in ('insights','signals') for r in data.get(group,{}).values())):
                out.append(dict(id=key,label=label,market=market,
                                costScope=sha256(('cost-v1:'+channel).encode()).hexdigest(),**data))
        if out and scopes:
            from .center227 import overview as center
            plan=center(db,uid,scopes)
            if plan is not None:
                for shop in out:
                    shop.pop('purchase225',None)
                out[0]['center227']=plan
    return sorted(out,key=lambda s:-max([0]+[r.get('benchmark',0) for r in s['lines']]+
                                        [r['target'] for r in s['suggestions'].values()]))


async def dashboard(db,user):
    from config import settings
    from starlette.concurrency import run_in_threadpool
    from finance569.principal import owned_history_stores570
    from .report_preview import is_canonical_store_id
    path=settings.native_finance_history_path
    if not (settings.native_finance_preview_enabled and path):
        return None
    shops=[row for row in await owned_history_stores570(db, str(user.id))
           if row[3] is None or is_canonical_store_id(row[3])]
    try:
        return await run_in_threadpool(overview,path,shops,str(user.id)) or None
    except (OSError,ValueError,TypeError,KeyError,IndexError,sqlite3.Error):
        return None


"""One admitted store snapshot. Refund rows are not proof of physical loss."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
import re
from .check219 import check
from .cost219 import cost
from .rank219 import rank


def extract(market,store,books,preview,positions):
    from . import wb219,ozon219,ym219
    adapter={'wildberries':wb219,'ozon':ozon219,'yandex':ym219}.get(market)
    if not adapter or not store:
        return []
    try:
        hashes={i:sha256(raw).hexdigest() for i,raw in enumerate(books,1)}
        linked=[]
        rows=adapter.extract(books,preview,store,linked) if market!='yandex' else adapter.extract(books,preview,store)
        for row in rows:
            match=re.search(r'[Фф]айл (\d+), лист (\d+), строка (\d+)$',row['ref'])
            if match:
                file,tab,line=map(int,match.groups())
                row['address']=f'{hashes[file]}:{tab}:{line}'
                row['ref']=f'Файл {positions[file]}, лист {tab}, строка {line}'
        if linked:
            from .follow223 import bind
            bind(rows,linked,market)
        return rows
    except (ValueError,ArithmeticError,KeyError,TypeError,IndexError):
        return [dict(ref='Проверьте формат отчёта',label='Не удалось сверить строки возвратов',
                     sku=None,order=None,qty=None,id=None,amount=None)]


def register(db,channel,records):
    """Replace a complete independent evidence set, never taken from XLSX metadata."""
    if not channel or not isinstance(records,list) or any(r.get('channel')!=channel for r in records):
        raise ValueError('wrong account')
    db.execute('CREATE TABLE IF NOT EXISTS proof219(channel TEXT PRIMARY KEY, payload TEXT NOT NULL)')
    db.execute('INSERT OR REPLACE INTO proof219 VALUES (?,?)',(channel,json.dumps(records,allow_nan=False)))


def lookup(db,channel):
    if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='proof219'").fetchone():
        stored=db.execute('SELECT payload FROM proof219 WHERE channel=?',(channel,)).fetchone()
        if stored:
            return json.loads(stored[0])
    return []


def project(rows,proofs,market,store,prior=None):
    by_address=defaultdict(list)
    owners=defaultdict(set)
    for p in proofs:
        if p.get('market')==market and p.get('store')==store and p.get('address'):
            by_address[p['address']].append(p)
            for e in p.get('events',[]):
                owners[e.get('id')].add(p['address'])
    ids=Counter(r.get('id') for r in rows)
    locations=Counter(r.get('address') for r in rows)
    out=[]
    for r in rows:
        addr=r.get('address')
        matches=by_address.get(addr,[])
        p=matches[0] if len(matches)==1 else {}
        reason='Сверьте складское поступление и компенсацию. Финансовая строка не подтверждает потерю.'
        result=dict(status='review',paid=None,outstanding=None,missing=None,reason=reason)
        conflict=(r.get('id') and ids[r['id']]>1 or addr and locations[addr]>1 or len(matches)>1)
        if p:
            conflict=conflict or not r.get('sku') or p.get('sku')!=r['sku'] or p.get('order')!=r.get('order')
            conflict=conflict or any(len(owners[e.get('id')])>1 for e in p.get('events',[]))
            if r.get('qty') is not None and p.get('qty')!=r['qty']:
                conflict=True
        if conflict:
            result.update(status='hold',reason='Возможный повтор или конфликт. Сверьте номер операции и строки возврата.')
            p={}
        elif (p.get('complete') is True and p.get('receiptRef') and p.get('paymentRef')
              and isinstance(p.get('events'),list)):
            result=check(p.get('qty'),p.get('unitCost') if p.get('costRef') else None,p['events'])
        logistics=p.get('logistics',{}) if p.get('logisticsRef') else {}
        charges={k:r.get(k) if r.get(k) is not None else logistics.get(k)
                 for k in ('forward','reverse','other','credit')}
        fees=cost(*(charges[k] for k in ('forward','reverse','other','credit')))
        if any(r.get(k) is not None and k in logistics and logistics[k]!=r[k] for k in charges):
            fees=dict(gross=None,net=None,reason='Суммы логистики расходятся.')
            charges={}
        from .reconcile220 import combine
        result,extra=combine(result,r,p,conflict)
        refs=[p.get(k) for k in ('receiptRef','paymentRef','logisticsRef')]+extra
        out.append(dict(result,sku=r.get('sku'),order=r.get('order'),ref=r['ref'],label=r['label'],
                        qty=r.get('qty') if r.get('qty') is not None else p.get('qty'),
                        amount=r.get('amount'),charges=charges,fees=fees,refs=[s for s in refs if s]))
        if r.get('historyNote'):
            out[-1]['reason']+=' '+r['historyNote']
        out[-1]['due']=(r.get('auto220') or {}).get('due')
        out[-1]['linked223']=r.get('linked223')
        out[-1]['prior223']=(prior or {}).get(r.get('sku'))
        out[-1]['facts223']=p.get('facts223') if p.get('complete') is True else None
        if p.get('basis222') and 'salesCheck' in r and p['basis222'].get('sold')!=r['salesCheck']:
            out[-1]['salesConflict']=True
            p={}
        out[-1].update(address=addr,cause=r.get('cause') or (r.get('auto220') or {}).get('cause'),
                       basis222=p.get('basis222') if p.get('complete') is True else None)
    from .prevent222 import report
    prevention=report(out)
    for item in out:
        item.pop('address')
        item.pop('basis222')
        item.pop('facts223')
        item.pop('linked223')
        item.pop('prior223')
    from .queue221 import queue
    ranked=queue(rank(out))
    from .draft220 import draft
    for item in ranked:
        item['draft']=draft(dict(item,market=market))
    return dict(items=ranked,omitted=0,prevention=prevention,moreSku=0)

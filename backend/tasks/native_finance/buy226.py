"""One replacement price snapshot per account; a price list is not an accrual."""
import base64
import json
from .change226 import change
from .impact226 import impact
from .match226 import match
from .tiers226 import optimize
from .order226 import order


def remember(db,channel,revision,prices):
    if not prices and not db.execute("SELECT 1 FROM sqlite_master WHERE name='prices226'").fetchone():
        return
    db.execute('CREATE TABLE IF NOT EXISTS prices226(channel TEXT PRIMARY KEY,revision TEXT,payload TEXT)')
    db.execute('INSERT OR REPLACE INTO prices226 VALUES(?,?,?)',
               (channel,revision,json.dumps(prices or [],allow_nan=False)))


def latest(db,channel,revision):
    if db.execute("SELECT 1 FROM sqlite_master WHERE name='prices226'").fetchone():
        saved=db.execute('SELECT payload FROM prices226 WHERE channel=? AND revision=?',(channel,revision)).fetchone()
        if saved:
            return json.loads(saved[0])
    return []


def apply_prices(e,prices):
    from .procurement225 import plan
    sku=e['sku']
    def hold(reason):
        return dict(sku=sku,hold=reason)
    found=match(prices,e.get('links'),e['market'],e['store'],sku,e.get('unit'))
    if not found:
        return hold('Сверьте поставщика, артикул, единицу закупки, магазин и повторы цены.')
    links={}
    for q in found:
        links.setdefault(q['supplier'],[]).append(q)
    offers=[]
    for old in e['offers']:
        group=links.pop(old['supplier'],[])
        if not group:
            continue
        if len({q['article'] for q in group})!=1:
            return hold('У поставщика несколько артикулов на один SKU. Уточните соответствие.')
        rates=sorted(group,key=lambda q:q['minimum'])
        offers.append(dict(old,price=rates[0]['price'],ref=rates[0]['ref'],prior=old['price'],tiers=rates))
    if links or not offers:
        return hold('Нет условий доставки, упаковки и проверки партии для выбранного поставщика.')
    result=plan(dict(e,offers=offers))
    if 'hold' in result:
        return result
    a=optimize(offers,e['demand'],e['budget'],e['maxBps'],e['net'],e['target'])
    lines=[]
    for o in offers:
        name=o['supplier']
        count=a['lots'].get(name,0)
        qty=count*o['qty']
        chosen=next((t for t in reversed(o['tiers']) if t['minimum']<=qty),None)
        t=chosen or o['tiers'][0]
        price=t['price']
        if count and (not chosen or price!=a['prices'][name]):
            return hold('Не удалось подтвердить оптовый порог.')
        line=dict(supplier=name,article=t['article'],minimum=t['minimum'],price=price,prior=o['prior'],
                  change=change(o['prior'],price),ref=t['ref'],qty=qty,lots=count)
        if count:
            good=count*(o['qty']-o['defects'])
            extra=count*(o['freight']+o['packing'])
            try:
                raw=order(name,[dict(article=t['article'],sku=sku,unit=e['unit'],qty=qty,price=price,ref=t['ref'])])
            except ValueError:
                return hold('Не удалось подготовить точный заказ. Проверьте реквизиты и сумму.')
            line.update(good=good,extra=extra,impact=impact(o['prior'],price,qty,good),
                        download=base64.b64encode(raw).decode('ascii'))
        lines.append(line)
    if a['cost'] is not None and sum(l['qty']*l['price']+l.get('extra',0) for l in lines)!=a['cost']:
        return hold('Сумма заказа не совпадает с планом.')
    return dict(sku=sku,unit=e['unit'],demand=e['demand'],budget=e['budget'],prices226=lines,
                allocation=a,source=e['source'])


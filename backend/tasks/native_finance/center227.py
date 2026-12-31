"""One explicit purchase cycle per owner. No inference from similar SKU strings."""
import base64
from collections import defaultdict
from hashlib import sha256
import json

from .allocate227 import allocate
from .buy226 import latest
from .catalog227 import catalog
from .demand227 import demand
from .draft227 import draft
from .freight227 import freight
from .links227 import recall
from .quality224 import money, text


def owner(uid):
    return sha256(json.dumps(['purchase227',uid]).encode()).hexdigest()


def configure(db,uid,cycle,budget,terms,channels):
    if not text(cycle) or not money(budget) or not channels or len(set(channels))!=len(channels):
        raise ValueError('invalid cycle')
    db.execute('CREATE TABLE IF NOT EXISTS center227(owner TEXT PRIMARY KEY,payload TEXT)')
    db.execute('INSERT OR REPLACE INTO center227 VALUES(?,?)',
               (owner(uid),json.dumps([cycle,budget,terms,channels],allow_nan=False)))


def hold(message):
    return dict(hold=message)


def overview(db,uid,shops):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='center227'").fetchone():
        return None
    setting=db.execute('SELECT payload FROM center227 WHERE owner=?',(owner(uid),)).fetchone()
    if not setting:
        return None
    cycle,budget,terms,channels=json.loads(setting[0])
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='offers225'").fetchone():
        return hold('Нет подтверждённых условий закупки.')
    entries=[]
    prices=[]
    links=[]
    for channel in channels:
        if channel not in shops:
            return hold('Проверьте доступность всех магазинов этого цикла.')
        market,store,revision=shops[channel]
        raw=db.execute('SELECT payload FROM offers225 WHERE channel=? AND revision=?',(channel,revision)).fetchone()
        rates=latest(db,channel,revision)
        records=json.loads(raw[0]) if raw else []
        if not rates or not records:
            return hold('Добавьте актуальный прайс и потребность каждого магазина.')
        for e in records:
            if (e.get('market'),e.get('store'),e.get('cycle'))!=(market,store,cycle):
                return hold('Магазин или период закупки не совпадает.')
        entries.extend(records)
        links.extend(l for l in recall(db,channel) if (l['market'],l['store'])==(market,store))
        prices.extend(dict(r,ref=f"{market} · {store} · {r['ref']}") for r in rates)
    plan=build(entries,prices,links,budget,terms,cycle)
    if 'editor' in plan:
        plan['scope']=owner(uid)
        plan['version']=sha256(json.dumps([cycle,channels,plan['editor']],sort_keys=True).encode()).hexdigest()
    return plan


def build(entries,prices,links,budget,terms,cycle):
    rates=catalog(prices)
    if not rates:
        return hold('Проверьте дубли, цены и оптовые пороги в прайсах.')
    directory=defaultdict(set)
    for r in rates:
        directory[r['supplier']].add((r['article'],r['unit']))
    mapping={}
    products={}
    for link in links:
        if link.get('confirmed') is not True:
            continue
        key=tuple(link[k] for k in ('market','store','sku','unit','supplier'))
        article=(link['supplier'],link['article'],link['unit'])
        val=(link['product'],link['article'])
        if mapping.setdefault(key,val)!=val or products.setdefault(article,val[0])!=val[0]:
            return hold('У артикула несколько соответствий. Уточните связь с товаром.')
    needs=[]
    values={}
    offers=defaultdict(dict)
    for e in entries:
        key=tuple(e[k] for k in ('market','store','sku','unit'))
        if (not money(e.get('net')) or not money(e.get('target')) or not money(e.get('demand'))
                or not e['demand'] or e.get('maxBps')!=10000):
            return hold('Проверьте спрос, доход и ограничения доли поставщика. Разделение одного товара не поддерживается.')
        found=set()
        for o in e['offers']:
            name=o['supplier']
            mapped=mapping.get((*key,name))
            if (not mapped or name not in terms or any(o.get(k)!=e[k] for k in ('market','store','sku','unit'))
                    or not text(o.get('riskRef'))):
                return hold('Подтвердите соответствие артикула, единицу, брак и условия поставщика.')
            product,article=mapped
            found.add(product)
            params=(article,e['unit'],o['qty'],o['defects'],o['available'],o['packing'])
            if offers[product].setdefault(name,params)!=params:
                return hold('По одному товару расходятся параметры партии.')
        if len(found)!=1 or key in values:
            return hold('Неоднозначная потребность или повтор SKU магазина.')
        values[key]=(e['net'],e['target'])
        needs.append(dict(market=key[0],store=key[1],sku=key[2],unit=key[3],product=found.pop(),qty=e['demand']))
    merged=demand(needs)
    if not merged:
        return hold('Не удалось сопоставить потребности магазинов.')
    groups=[]
    for item in merged:
        product=item['product']
        value=0
        required=0
        common=set(offers[product])
        for part in item['parts']:
            key=tuple(part[k] for k in ('market','store','sku','unit'))
            net,target=values[key]
            value+=net*part['qty']
            required+=target*part['qty']
            common.intersection_update(o['supplier'] for e in entries if tuple(e[k] for k in ('market','store','sku','unit'))==key for o in e['offers'])
        candidates=[]
        for name in sorted(common):
            article,unit,qty,bad,available,packing=offers[product][name]
            if not all(money(x) for x in (qty,bad,available,packing)) or qty<=bad:
                return hold('Проверьте размер партии и доступный остаток.')
            lots=(item['qty']+qty-bad-1)//(qty-bad)
            if lots>available:
                continue
            count=lots*qty
            tier=max((r for r in rates if r['supplier']==name and r['article']==article and
                      r['unit']==unit and r['minimum']<=count),key=lambda r:r['minimum'],default=None)
            if not tier:
                continue
            goods=count*tier['price']
            if goods+lots*packing>value-required:
                continue
            candidates.append(dict(supplier=name,article=article,product=product,unit=unit,qty=count,
                price=tier['price'],ref=tier['ref'],goods=goods,packing=lots*packing,value=value,
                required=required,good=lots*(qty-bad)))
        groups.append(candidates)
    plan=finish(groups,merged,directory,terms,budget,cycle)
    if 'hold' not in plan:
        editable=[]
        for item in merged:
            product=item['product']
            parts=[]
            eligible=set(offers[product])
            for part in item['parts']:
                key=tuple(part[k] for k in ('market','store','sku','unit'))
                net,target=values[key]
                parts.append(dict(part,net=net,target=target))
                eligible.intersection_update(o['supplier'] for e in entries if
                    tuple(e[k] for k in ('market','store','sku','unit'))==key for o in e['offers'])
            options=[]
            for name in sorted(eligible):
                article,unit,qty,bad,available,packing=offers[product][name]
                options.append(dict(supplier=name,article=article,qty=qty,defects=bad,available=available,
                                    packing=packing,confirmed=True))
            editable.append(dict(product=product,unit=item['unit'],qty=item['qty'],parts=parts,offers=options))
        plan['editor']=dict(needs=editable,budget=budget,rates=rates,
                            terms={k:dict(v,enabled=True) for k,v in terms.items()})
    return plan


def finish(groups,merged,directory,terms,budget,cycle):
    result=allocate(groups,terms,budget)
    if result['cost'] is None:
        return hold(result['note'])
    by_supplier=defaultdict(list)
    for row in result['selected']:
        by_supplier[row['supplier']].append(row)
    orders=[]
    for name,lines in sorted(by_supplier.items()):
        goods=sum(r['goods'] for r in lines)
        packing=sum(r['packing'] for r in lines)
        transport=freight(goods,terms[name])
        if transport['charge'] is None:
            return hold(transport['note'])
        try:
            data=draft(name,lines)
        except ValueError:
            return hold('Сверьте артикулы и количество перед выгрузкой.')
        orders.append(dict(name=name,lines=lines,goods=goods,packing=packing,shipping=transport['charge'],
                           gap=transport['gap'],minimum=terms[name]['minimum'],free=terms[name]['free'],
                           download=base64.b64encode(data).decode('ascii')))
    cost=sum(o['goods']+o['packing']+o['shipping'] for o in orders)
    if cost!=result['cost'] or cost>budget:
        return hold('Сумма заказов не совпала с планом.')
    selected={r['product'] for r in result['selected']}
    for item,group in zip(merged,groups):
        item['status']='В заказе' if item['product'] in selected else (
            'Вне плана при текущем бюджете и условиях' if group else 'Нет подходящей партии по цене и объёму')
    return dict(cycle=cycle,budget=budget,cost=cost,gain=sum(r['value'] for r in result['selected'])-cost,
                orders=orders,needs=merged,catalog=[dict(name=k,count=len(v)) for k,v in sorted(directory.items())])


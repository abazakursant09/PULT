"""Local verified purchase evidence, scoped to the store and financial revision."""
import json
from .quality224 import money, text
from .rating225 import rating
from .landed225 import landed
from .compare225 import compare
from .ceiling225 import ceiling
from .discount225 import discount
from .split225 import split


def register(db,channel,revision,records):
    if not channel or not revision or not isinstance(records,list) or any(
            r.get('channel')!=channel or r.get('revision')!=revision for r in records):
        raise ValueError('wrong purchase scope')
    db.execute('CREATE TABLE IF NOT EXISTS offers225(channel TEXT PRIMARY KEY,revision TEXT,payload TEXT)')
    db.execute('INSERT OR REPLACE INTO offers225 VALUES(?,?,?)',
               (channel,revision,json.dumps(records,allow_nan=False)))


def load(db,channel,revision,market,store):
    from .buy226 import latest, apply_prices
    prices=latest(db,channel,revision)
    missing=[dict(sku='—',hold='Подтвердите связь артикулов поставщиков с товарами и условия закупки для этой загрузки.')] if prices else []
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='offers225'").fetchone():
        return missing
    saved=db.execute('SELECT payload FROM offers225 WHERE channel=? AND revision=?',(channel,revision)).fetchone()
    if not saved:
        return missing
    entries=json.loads(saved[0])
    by_sku={}
    for e in entries:
        if e.get('market')!=market or e.get('store')!=store or not text(e.get('sku')):
            continue
        sku=e['sku']
        if sku in by_sku:
            by_sku[sku]=dict(sku=sku,hold='Есть несколько планов закупки одного товара. Сверьте версии.')
        else:
            by_sku[sku]=apply_prices(e,prices) if prices else plan(e)
    return list(by_sku.values()) or missing


def plan(e):
    def hold(reason):
        return dict(sku=e.get('sku'),hold=reason)
    if not text(e.get('source')) or not text(e.get('unit')) or not text(e.get('sku')):
        return hold('Укажите источник, SKU и единицу закупки.')
    if not all(money(e.get(k)) for k in ('net','target','budget','demand','maxBps')) or not (
            e['demand'] and 0<e['maxBps']<=10000 and e['net']>e['target']):
        return hold('Сверьте выручку после расходов, целевой доход, потребность, бюджет и лимит поставщика.')
    actual,quotes,eligible=[],[],[]
    batches={}
    for kind in ('history','offers'):
        if not isinstance(e.get(kind),list):
            return hold('Не указан состав документов.')
        for row in e[kind]:
            if (not isinstance(row,dict) or not text(row.get('supplier')) or not text(row.get('ref'))
                    or any(row.get(k)!=e.get(k) for k in ('market','store','sku','unit'))
                    or not all(money(row.get(k)) for k in ('price','qty','defects','freight','packing'))
                    or not row['price'] or row['qty']<=row['defects']):
                return hold('Сверьте магазин, товар, единицы, брак и расходы по каждой партии.')
            historical=kind=='history'
            credit=row.get('credit') if historical else 0
            price,qty,bad,freight,packing=(row[k] for k in ('price','qty','defects','freight','packing'))
            cost=landed(price,qty,bad,freight,packing,credit)
            if not money(cost['total']) or not cost['good']:
                return hold('Проверьте фактическое возмещение и пригодное количество.')
            supplier=row['supplier']
            if historical:
                batch=row.get('batch')
                if not text(batch) or row.get('closed') is not True or not text(row.get('act')):
                    return hold('Для рейтинга нужны закрытые партии с актами осмотра.')
                if batch in batches:
                    if batches[batch]!=row:
                        return hold('Противоречивые сведения об одной партии.')
                    continue
                batches[batch]=row
                actual.append(dict(supplier=supplier,batch=batch,total=cost['total'],good=cost['good']))
                continue
            if not text(row.get('riskRef')):
                return hold(f'{supplier}: подтвердите ожидаемый брак актом по сопоставимой партии или оценкой поставщика.')
            if (not money(row.get('available')) or not row['available']
                    or any(o['supplier']==supplier for o in quotes)):
                return hold('Сверьте доступность, оценку брака и повторы предложений.')
            cap=ceiling(e['net'],e['target'],qty,bad,freight,packing)
            quote=dict(supplier=supplier,price=price,qty=qty,bad=bad,freight=freight,packing=packing,
                       ref=row['ref'],cap=cap,discount=discount(price,cap,qty),**cost)
            quotes.append(quote)
            if cap is not None and price<=cap:
                eligible.append(dict(supplier=supplier,total=cost['total'],good=cost['good'],available=row['available']))
    if not quotes:
        return hold('Добавьте предложения поставщиков по этому SKU.')
    result=split(eligible,e['demand'],e['budget'],e['maxBps'])
    target_budget=(e['net']-e['target'])*e['demand']
    if not eligible:
        result['note']='Ни одно предложение не сохраняет целевой доход. Согласуйте цену до закупки.'
    elif result['cost'] is None:
        feasible=split(eligible,e['demand'],2**53-1,e['maxBps'])
        if feasible['cost'] is not None and feasible['cost']>e['budget']:
            result['shortfall']=feasible['cost']-e['budget']
    if result['cost'] is not None and result['cost']>target_budget:
        result=dict(lots={},cost=None,note='Из-за округления до целых партий целевой доход не сохраняется. Уточните размер партии.')
    return dict(sku=e['sku'],unit=e['unit'],source=e['source'],history=rating(actual),
                quotes=quotes,comparison=compare(quotes),demand=e['demand'],budget=e['budget'],
                maxBps=e['maxBps'],target=e['target'],net=e['net'],allocation=result)


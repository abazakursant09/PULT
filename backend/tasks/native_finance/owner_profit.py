"""Projection of reviewed R4 controls. Never persist seller cost inputs."""
from .pilot_margin import ARTICLES, _ledger, _periods, _require
from .pilot_report import fingerprint


def booking_field(label):
    from .model import norm
    return {'сумма реализации':'sales', 'логистика':'delivery', 'оплата за клик':'ads',
            'комиссия за продажу':'fee'}.get(norm(label))


def direct_pair(books):
    """Only booked Ozon lines; no inferred returns or shared allocations."""
    periods = []
    pairs = {}
    for i, ((start, end), _, entries, _) in enumerate(sorted(books, key=lambda x:x[0])):
        periods.append(f'{start}/{end}')
        for _, (label, sku, amount, _, qty) in entries:
            field = booking_field(label)
            cents = int(amount * 100)
            if not field or not sku or cents != amount * 100:
                return
            if sku not in pairs:
                pairs[sku] = [dict(sales=0, delivery=0, ads=0, fee=0, other=0, refunds=0,
                                   qty=0, previous=0, current=0) for _ in range(2)]
            row = pairs[sku][i]
            if field == 'sales':
                if not qty or not 0 < qty <= 1000000 or qty != int(qty) or cents <= 0:
                    return
                row['qty'] += int(qty)
                row[field] += cents
            elif cents <= 0:
                row[field] -= cents
            else:
                return
    try:
        _periods({'intake': {'periods': periods}})
    except ValueError:
        return
    if not pairs or any(not r['qty'] or max(r.values()) > 10**14 for pair in pairs.values() for r in pair):
        return
    return [dict(sku=k, unit='ед. отчёта', net=False, pair=v, direct=True)
            for k, v in sorted(pairs.items())]


def project(binding, owner, extra):
    try:
        _require(owner and extra['owner'] == owner and extra['binding'] == fingerprint(binding))
        periods = _periods({'intake': {'periods': binding[2]}})
        data = extra['margin']
        _require(data['periods'] == periods and data['complete'] is True)
        _ledger(data)
        rows = {r['id']: r for r in data['rows']}
        result = []
        for sku, product in data['products'].items():
            net = product['basis'] == 'после комиссии'
            pair = []
            for i, control in enumerate(product['controls']):
                sales, refunds, fee, delivery, other = (control[a]['total'] for a in ARTICLES)
                qty = sum(rows[k]['qty'] for k in control['Продажи']['ids'])
                back = [0, 0]
                for k in control['Возвраты']['ids']:
                    r = rows[k]
                    back[rows[r['sale']]['period']] += r['qty']
                ads = 0
                for k in control['Прочие переменные']['ids']:
                    r = rows[k]
                    _require(r['category'] in ('ads', 'other'))
                    if r['category'] == 'ads':
                        ads += r['amount']
                values = dict(sales=sales, refunds=refunds, fee=0 if net else fee,
                              delivery=delivery, ads=ads, other=other-ads, qty=qty,
                              previous=back[0], current=back[1])
                _require(all(abs(n) <= 10**14 for n in values.values()))
                pair.append(values)
            result.append(dict(sku=sku, unit=product['unit'], net=net, pair=pair))
            if 'assortment' in product:
                from .assortment import project as assortment
                result[-1]['assortment']=assortment(product['assortment'],sku,product['unit'],periods[-1])
                fact=result[-1]['assortment']
                if fact and fact.get('peer'):
                    peer=data['products'].get(fact['peer'])
                    if not peer or not product.get('group') or product['group']!=peer.get('group'):
                        fact.pop('peer')
                        fact.pop('overlap')
            if 'trial' in product:
                from .scenario import trial
                result[-1]['trial']=trial(product['trial'],sku,product['unit'],periods[-1])
        return result
    except (ValueError, KeyError, TypeError, IndexError, AttributeError):
        return None

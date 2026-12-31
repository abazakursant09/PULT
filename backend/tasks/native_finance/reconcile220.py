"""Reconcile supplemental return movements only inside one admitted upload."""
from . import deadline220, match220


def parse(market,raw,store,sheets):
    from . import wb220,ozon220,ym220
    return {'wildberries':wb220,'ozon':ozon220,'yandex':ym220}[market].extract(raw,store,sheets)


def attach(rows,books,positions):
    events=[dict(event,ref=f"Файл {positions[raw]}, {event['ref']}")
            for raw,records in books.items() for event in records]
    from .audit221 import audit
    movements=[e for e in events if e['kind']!='tracking']
    issues=audit(movements)
    results=match220.match(rows,movements)
    from collections import defaultdict
    groups=defaultdict(list)
    for event in events:
        groups[event['order'],event['sku']].append(event)
    for row in rows:
        entry=results.get(row.get('address'))
        if not entry:
            continue
        item=dict(entry)
        key=row.get('order'),row.get('sku')
        group=groups[key]
        tracking=[e for e in group if e['kind']=='tracking']
        if tracking:
            item['refs']+=[e['ref'] for e in tracking]
            if len(tracking)!=1:
                item=dict(status='hold',reason='Повтор статусов по заказу и SKU.',refs=item['refs'])
            elif row.get('qty') not in (None,tracking[0]['value']):
                item=dict(status='hold',reason=f"Количество расходится: финансовый отчёт — {row['qty']} шт., дополнительный отчёт — {tracking[0]['value']} шт.",refs=item['refs'])
            elif item['status']=='review':
                item['reason']=('В финансовом отчёте нет количества для сверки с движением товара.'
                                if row.get('qty') is None else 'Статус отправления не подтверждает поступление на склад.')
        if key in issues:
            item=dict(status='hold',reason=issues[key],refs=item['refs'])
        if len(tracking)==1 and item['status']!='hold':
            item['cause']=tracking[0].get('cause')
        if item['status']=='review':
            dates={(e.get('returned'),e.get('due'),e.get('asof')) for e in group}
            if len(dates)==1:
                returned,due,asof=dates.pop()
                item['reason']+=' '+deadline220.deadline(returned,due,asof)
                if returned and due and asof and returned<=due and returned<=asof:
                    item['due']=due
        row['auto220']=item


def combine(result,row,proof,conflict):
    evidence=row.get('auto220')
    if row.get('historyHold'):
        return dict(status='hold',paid=None,outstanding=None,missing=None,
                    reason=row['historyHold']),(evidence or {}).get('refs',[])
    if not evidence or conflict:
        return result,[]
    refs=evidence.get('refs',[])
    if proof:
        return dict(status='hold',paid=None,outstanding=None,missing=None,
                    reason='Есть два источника подтверждения. Сверьте операции, суммы не объединены.'),refs
    return dict(status=evidence['status'],reason=evidence['reason'],paid=evidence.get('paid'),
                missing=evidence.get('missing'),outstanding=None),refs


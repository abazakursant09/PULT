"""One complete admitted upload per store; no inference from equal amounts."""
import re
from hashlib import sha256
from .link218 import link
from .net218 import net
from .queue218 import queue

ACTIONS = {
    'loss':'Сверьте списание с актом утраты и найдите номер претензии.',
    'payment':'Найдите в акте номер потери, к которой относится компенсация.',
    'reversal':'Сверьте сторно с номером исходной выплаты.',
    'review':'Проверьте основание удержания. Само по себе оно не доказывает потерю.',
}


def reconcile(rows):
    linked=link(rows)
    items=[]
    for group in linked['groups']:
        base=next(r for r in group if r['kind']=='loss')
        result=net(group)
        # Unallocated money may belong to this case. Never claim an open
        # balance just because the payment did not carry a reference.
        if any(r['kind'] in ('payment','reversal') and
               (not r.get('sku') or not base.get('sku') or base['sku']==r['sku'])
               for r in linked['review']):
            result=dict(status='hold',outstanding=None,paid=None,loss=None,
                        reason='Есть несвязанная выплата или сторно. Проверьте номер операции.')
        result.update(case=base['case'],ref=base['ref'],sku=base['sku'],label=base['label'],
                      refs=list(dict.fromkeys(r['ref'] for r in group)))
        items.append(result)
    for row in sorted(linked['review'],key=lambda r:(-r['amount'],r['ref'])):
        items.append(dict(status='review',case=None,ref=row['ref'],refs=[row['ref']],
                          kind=row['kind'],sku=row.get('sku'),amount=row['amount'],
                          outstanding=None,label=row['label'],reason=ACTIONS[row['kind']]))
    result=queue(items)
    result['omitted']=0
    return result


def extract(market,store,books,preview,positions):
    from . import wb218,ozon218,ym218
    parser={'wildberries':wb218,'ozon':ozon218,'yandex':ym218}.get(market)
    if not store or not parser:
        return None
    try:
        rows=parser.extract(books,preview,store)
        # Routine commissions, delivery charges and promo rebates are not stock losses.
        terms=('ущерб','компенсац','сторно','штраф','удержани','утрат','утер','потер','поврежд','порч','брак','недостач')
        rows=[r for r in rows if (r['kind']!='review' or any(t in r['label'].lower() for t in terms))
              and not any(t in r['label'].lower() for t in ('скидк','бонус','лояльност','кешбэк'))]
        if market=='yandex':
            for r in rows:
                # Buyer reimbursements are not seller claim settlements.
                if 'покупателя' in r['label'].lower():
                    r['kind']='review'
        digests={i:sha256(raw).hexdigest() for i,raw in enumerate(books,1)}
        for row in rows:
            if not row['ref'] or type(row['amount']) is not int or not 0<row['amount']<=2**53-1:
                raise ValueError
            address=re.search(r'[Фф]айл (\d+), лист (\d+), строка (\d+)$',row['ref'])
            if address and row['kind'] in ('payment','reversal'):
                file,tab,line=map(int,address.groups())
                row['address']=f'{digests[file]}:{tab}:{line}'
            if positions:
                row['ref']=re.sub(r'(XLSX №|[Фф]айл )(\d+)(?= · лист |, лист )',
                                  lambda m:m[1]+str(positions[int(m[2])]),row['ref'])
        if not rows:
            return None
        report=reconcile(rows)
        report['evidence']=[{k:r[k] for k in ('address','sku','kind','amount','ref')}
                            for r in rows if 'address' in r]
        return report
    except (ValueError,TypeError,ArithmeticError,KeyError,IndexError):
        return dict(items=[],error='Не удалось сверить строки потерь. Проверьте состав и версии отчётов.')

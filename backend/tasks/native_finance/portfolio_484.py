"""Signed period ledger. No allocation of general store expenses."""
from .ledger_484 import ledger
from .loss_484 import diagnose
from .threshold_484 import threshold
from .xlsx import ReportError


def portfolio(a,b):
    books = [ledger(a), ledger(b)]
    audit = []
    for rows,book in zip((a,b),books):
        total = sum(v[2] for v in rows)*100
        assigned = sum(r['net'] for sku,r in book.items() if sku)
        general = book.get('',{}).get('net',0)
        if assigned+general != total or sum(x['count'] for x in book.values()) != len(rows):
            raise ReportError('Суммы по товарам и магазину не сходятся с исходными строками.')
        audit.append(dict(assigned=str(assigned),general=str(general),total=str(int(total)),
                          count=len(rows),unlinked=book.get('',{}).get('count',0)))

    def decision(old,new):
        if not new:
            return 'Нет новых строк'
        if new['net'] < 0:
            return 'Разобрать минус' if new['qty'] else 'Сверить без продаж'
        if not new['qty'] or not old or not old['qty'] or min(old['net'],new['net'])<=0:
            return 'Проверить базу'
        if new['net']*old['qty'] < old['net']*new['qty']:
            return 'Проверить снижение'
        if any(r['net']<=max(0,r['parts'].get('Пересчёт стоимости услуг',0)) for r in (old,new)):
            return 'Проверить базу'
        return 'Оценить расширение'

    def pack(row):
        if row is None:
            return None
        return dict(net=str(row['net']),qty=str(row['qty']) if row['qty'] else None,
                    parts={k:str(v) for k,v in row['parts'].items()},refs=row['refs'])
    items=[]
    for sku in set(books[0])|set(books[1]):
        old,new=(bk.get(sku) for bk in books)
        mode=decision(old,new) if sku else 'Без распределения'
        finding=diagnose(old,new) if sku else None
        if sku and old and new and old['qty'] and new['qty']:
            def unit_value(r):
                whole,frac=divmod(abs(r['net']),r['qty'])
                whole+=int(2*frac>=r['qty'])
                return ('−' if r['net']<0 else '')+f'{whole//100:,}'.replace(',', ' ')+f',{whole%100:02d} ₽'
            finding['reason']+=f" На единицу продажи: {unit_value(old)} → {unit_value(new)}."
            if mode=='Оценить расширение':
                finding['check']+=' Проверьте стоимость товара, рекламу и доступный запас до пробной поставки.'
        items.append(dict(sku=sku,mode=mode,old=pack(old),new=pack(new),
                          finding=finding,
                          limit=threshold(new) if sku else None))
    def order(item):
        mode=item['mode']
        priority=['Разобрать минус','Сверить без продаж','Проверить снижение',
                  'Оценить расширение','Проверить базу','Нет новых строк','Без распределения'].index(mode)
        net=int(item['new']['net']) if item['new'] else 0
        return priority, net if priority<2 else -net,item['sku']
    return dict(items=sorted(items,key=order),audit=audit)


"""Offline acceptance adapter. No write to a procurement system."""
from datetime import date,timedelta
from .supply77 import preview77
from .xlsx import read_xlsx, ReportError

TITLE='Учебный план закупок'
COLUMNS=['SKU','Продано','Дни продаж','Склад','Доступное поступление','Страховой запас','Доход, коп','Цель, коп',
         'Поставщик','Стоимость годной, коп','Мощность','Производство','Перевозка','Приёмка','Задержка']


def check(value):
    if not value:
        raise ReportError('Сверьте магазин, период, остатки, сроки и условия поставщиков.')


def num(x):
    check(str(x).isascii() and str(x).isdigit() and len(str(x))<=8)
    return int(x)


def read78(view,market,store,raw,index):
    sheets=read_xlsx(raw)
    check(len(sheets)==1)
    rows=sheets[0].rows
    period=max(view['intake']['periods'])
    check(2<len(rows)<=52 and set(rows[0][1])==set(range(1,6)))
    check([rows[0][1][i] for i in range(1,5)]==[TITLE,market,str(store),period])
    budget=num(rows[0][1][5])
    check(rows[1][1]==dict(enumerate(COLUMNS,1)))
    as_of=str(date.fromisoformat(period.split('/')[1])+timedelta(days=1))
    past={(r['sku'],r['supplier']):r for r in view['suppliers77'] if r['period']==period}
    historical={sku for sku,_ in past}
    seen=set()
    items={}
    for line,cells in rows[2:]:
        check(set(cells)==set(range(1,len(COLUMNS)+1)))
        sku,supplier=cells[1],cells[9]
        check(all(isinstance(x,str) and x.strip()==x and 0<len(x)<80 for x in (sku,supplier)))
        identity=(sku,supplier)
        check(identity not in seen)
        seen.add(identity)
        sales,days,stock,incoming,safety,net,target=[num(cells[i]) for i in range(2,9)]
        check(0<days<=366)
        info=dict(sku=sku,asOf=as_of,sales=sales,days=days,stock=stock,incoming=incoming,safety=safety,net=net,target=target)
        item=items.setdefault(sku,dict(info,offers=[],refs=[]))
        check(all(item[k]==v for k,v in info.items()))
        cap,make,ship,receive,delay=[num(cells[i]) for i in range(11,16)]
        check(max(make,ship,receive,delay)<=365 and cap<=10000)
        refs=[f'Файл {index}, лист 1, строка {line}']
        if sku in historical:
            r=past.pop(identity,None)
            check(r and cells[10]=='По приёмке' and (cap,net,target,delay)==(r['capacity'],r['net'],r['target'],r['delay']))
            good=r['units']-r['short']-r['defects']
            total=r['price']*r['units']+r['freight']-r['credit']+r['loss']
            check(good>0 and total>0)
            cost=(total+good-1)//good
            refs.extend(r['refs'])
        else:
            cost=num(cells[10])
        check(0<cost<10**8)
        item['refs'].extend(refs)
        item['offers'].append(dict(supplier=supplier,cost=cost,capacity=cap,production=make,transit=ship,
                                   acceptance=receive,delay=delay,refs=refs))
    check(not past and historical)
    return dict(budget=budget,items=list(items.values()))


def preview78(market,store,raw_books,selected,*,reviewed_path):
    books=list(raw_books)
    rows=read_xlsx(books[-1])[0].rows if books else []
    if not rows or rows[0][1].get(1)!=TITLE:
        return preview77(market,store,books,selected,reviewed_path=reviewed_path)
    view=preview77(market,store,books[:-1],selected,reviewed_path=reviewed_path)
    check(view.get('suppliers77'))
    view['plan78']=read78(view,market,store,books[-1],len(books))
    view['documentReview']['documents'].append(dict(index=len(books),status='accepted',periods=[],
        form='План закупок',note='Учебные параметры сценария, не начисление.'))
    view['intake']['files']+=1
    return view

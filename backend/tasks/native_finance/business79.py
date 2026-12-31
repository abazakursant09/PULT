"""Synthetic planning supplement only. Its cycle is independent of accounting windows."""
from datetime import date
from .native_intake import build_configured_intake_preview
from .xlsx import read_xlsx, ReportError

TITLE='Учебный план собственника'
NAMES={'wildberries':'WB','ozon':'Ozon','yandex':'Яндекс Маркет'}
EXIT=['Распродажа','Перемещение','Возврат поставщику','Ожидание']
FIELDS=['Товар','SKU','Остаток','Цена','Доход','Лимит','Оплата','Сезон','План','Факт','Прогноз прибыли','Прибыль','Дней без продаж',
        *[f'{k} {i}' for i in [1,2] for k in ['Продано','Дни','Без остатка','Акции','Дни акций']],*EXIT]


def check(ok):
    if not ok:
        raise ReportError('Проверьте магазин, период и параметры общего плана.')


def num(v,signed=False):
    check(str(v).isascii() and len(str(v))<=8 and (str(v).removeprefix('-') if signed else str(v)).isdigit())
    return int(v)


def day(v):
    try:
        check(date.fromisoformat(str(v)).isoformat()==v)
    except ValueError:
        check(False)
    return v


def parse79(raw,m,s,index):
    sheets=read_xlsx(raw)
    check(len(sheets)==1)
    rows=sheets[0].rows
    check(5<=len(rows)<=34)
    def vals(i,n):
        cells=rows[i][1]
        check(set(cells)==set(range(1,n+1)))
        return [cells[k] for k in range(1,n+1)]
    title,market,store,cycle,budget,opening,reserve=vals(0,7)
    check((title,market,store)==(TITLE,m,str(s)))
    cycle=day(cycle)
    pool={}
    flows=[]
    i=1
    while i<len(rows) and rows[i][1].get(1) in ('Склад','Деньги'):
        kind,key,value=vals(i,3)
        if kind=='Склад':
            check(isinstance(key,str) and key.strip() and key not in pool)
            pool[key]=num(value)
        else:
            check(day(key)>=cycle)
            flows.append(dict(day=key,amount=num(value,True)))
        i+=1
    check(pool and flows and i<len(rows)-1 and vals(i,len(FIELDS))==FIELDS)
    lanes=[]
    for j in range(i+1,len(rows)):
        v=vals(j,len(FIELDS))
        product,sku=v[:2]
        check(product in pool and isinstance(sku,str) and sku.strip() and all(l['sku']!=sku for l in lanes))
        stock,cost,net,capacity=map(num,v[2:6])
        check(cost>0 and day(v[6])>=cycle and capacity<=5000)
        history=[]
        for a in (13,18):
            sales,days,out,promo,promoDays=map(num,v[a:a+5])
            check(days>0 and out+promoDays<=days and promo<=sales and (promoDays or not promo))
            history.append(dict(sales=sales,days=days,out=out,promo=promo,promoDays=promoDays))
        lanes.append(dict(market=NAMES[m],sku=sku,product=product,stock=stock,cost=cost,net=net,capacity=capacity,
            pay=v[6],season=num(v[7]),pastPlan=num(v[8]),pastActual=num(v[9]),expectedProfit=num(v[10],True),
            pastProfit=num(v[11],True),idle=num(v[12]),history=history,
            exits=[dict(name=k,value=num(x,True)) for k,x in zip(EXIT,v[23:])],
            refs=[f'{NAMES[m]} · файл {index}, лист 1, строки 1–{rows[i][0]} и {rows[j][0]}']))
        check(0<num(v[7])<=500 and all(h['sales']<=100000 for h in history))
    return dict(market=m,cycle=cycle,budget=num(budget),opening=num(opening),reserve=num(reserve),
                pool=dict(sorted(pool.items())),flows=sorted(flows,key=lambda f:(f['day'],f['amount'])),lanes=lanes)


def preview79(market,store,raw_books,selected,*,reviewed_path):
    books=list(raw_books)
    last=read_xlsx(books[-1])[0].rows if books else []
    extra=books.pop() if last and last[0][1].get(1)==TITLE else None
    view=build_configured_intake_preview(market,store,books,selected,reviewed_path=reviewed_path)
    if extra:
        view['business79']=parse79(extra,market,store,len(books)+1)
        view['documentReview']['documents'].append(dict(index=len(books)+1,status='accepted',periods=[],
            form='Общий план',note='Синтетический сценарий, не начисление.'))
        view['intake']['files']+=1
    return view

"""Isolated, synthetic planning evidence. Never added to marketplace charges."""
from calendar import monthrange
from datetime import date
from .business79 import check,num,NAMES
from .native_intake import build_configured_intake_preview
from .xlsx import read_xlsx

TITLE='Учебный цикл решений'
KINDS={'Закупка','Реклама','Перемещение','Распродажа'}


def month(v):
    try:
        d=date.fromisoformat(str(v)+'-01')
        check(d.isoformat()[:7]==v)
        return monthrange(d.year,d.month)[1]
    except ValueError:
        check(False)


def parse80(raw,m,s,index):
    sheets=read_xlsx(raw)
    check(len(sheets)==1)
    rows=sheets[0].rows
    check(2<=len(rows)<=64)
    def cells(row):
        check(set(row)==set(range(1,len(row)+1)))
        return [row[k] for k in range(1,len(row)+1)]
    header=cells(rows[0][1])
    check(len(header)==9 and header[:3]==[TITLE,m,str(s)])
    cycle,sku,barcode,pack,budget,available=header[3:]
    month(cycle)
    check(isinstance(sku,str) and sku.strip() and isinstance(barcode,str) and num(pack)>0)
    first=f'{NAMES[m]} · файл {index}, лист 1'
    line=dict(market=NAMES[m],sku=sku,barcode=barcode,pack=num(pack),months=[],refs=[first+', строка 1'])
    part=dict(market=m,cycle=cycle,lines=[line],budget=num(budget),available=num(available),actions=[],facts=[])
    for n,row in rows[1:]:
        v=cells(row)
        refs=[first+f', строка {n}']
        if v[0]=='Месяц':
            check(len(v)==9 and v[1]<cycle)
            days=month(v[1])
            sales,stock,fees,returns,out,promoDays,promo=map(num,v[2:])
            check(out+promoDays<=days and promo<=sales and (promoDays or not promo))
            line['months'].append(dict(month=v[1],days=days,sales=sales,stock=stock,fees=fees,returns=returns,
                out=out,promoDays=promoDays,promo=promo,refs=refs))
        elif v[0]=='План':
            check(len(v)==10 and v[2] in KINDS and v[3]==sku and num(v[5])>0)
            check(all(isinstance(v[k],str) and v[k].strip() for k in (1,4,9)))
            part['actions'].append(dict(id=v[1],kind=v[2],sku=sku,warehouse=v[4],qty=num(v[5]),cost=num(v[6]),
                gain=num(v[7],True),units=num(v[8]),source=v[9],refs=refs))
        else:
            check(v[0]=='Факт' and len(v)==6 and v[2] in KINDS and v[3]==sku and num(v[4])>0)
            part['facts'].append(dict(id=v[1],kind=v[2],sku=sku,qty=num(v[4]),gain=num(v[5],True),refs=refs))
    check(len({a['id'] for a in part['actions']})==len(part['actions']))
    return part


def accumulate(old,new):
    if not old or new['cycle']!=old['cycle']:
        if not new['actions'] or not new['lines'][0]['months']:
            new['issue']='missing plan'
        return new
    before,after=old['lines'][0],new['lines'][0]
    def clean(a):
        return {k:v for k,v in a.items() if k!='refs'}
    if (old.get('issue') or any(old[k]!=new[k] for k in ('budget','available','market'))
            or any(before[k]!=after[k] for k in ('sku','pack','barcode'))
            or new['actions'] and sorted(map(clean,new['actions']),key=str)!=sorted(map(clean,old['actions']),key=str)):
        return dict(old,issue='conflict')
    months={r['month']:r for r in before['months']}
    for r in after['months']:
        if clean(months.setdefault(r['month'],r))!=clean(r):
            return dict(old,issue='history')
    facts=list(old['facts'])
    for r in new['facts']:
        if not any(clean(r)==clean(f) for f in facts):
            facts.append(r)
    check(len(facts)<=128 and len(months)<=120)
    return dict(old,lines=[dict(before,months=sorted(months.values(),key=lambda r:r['month']))],facts=facts)


def preview80(market,store,raw_books,selected,*,reviewed_path):
    books=list(raw_books)
    last=read_xlsx(books[-1])[0].rows if books else []
    extra=books.pop() if last and last[0][1].get(1)==TITLE else None
    view=build_configured_intake_preview(market,store,books,selected,reviewed_path=reviewed_path)
    if extra:
        view['business80']=parse80(extra,market,store,len(books)+1)
        view['documentReview']['documents'].append(dict(index=len(books)+1,status='accepted',periods=[],
            form='Операции цикла',note='Синтетический разбор, не начисление.'))
        view['intake']['files']+=1
    return view

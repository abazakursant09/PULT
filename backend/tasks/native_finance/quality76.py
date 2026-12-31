"""Offline synthetic acceptance only: one quality ledger bound to the exact financial books."""
from hashlib import sha256
from .native_intake import build_configured_intake_preview
from .xlsx import ReportError, read_xlsx

TITLE='Учебный акт качества 76'
FIELDS=['Возврат','Период','SKU','Партия','Поставщик','Продано','Причина','Тема отзыва','Повреждение, коп','Уценка, коп','Возмещено, коп','Ответственность подтверждена']
OPTIONS=['Упаковка','Карточка','Смена поставщика','Остановка закупки']
FIELDS += [name+suffix for name in OPTIONS for suffix in (' затраты, коп',' предотвращено')]


def digest(books):
    return sha256(b''.join(sha256(raw).digest() for raw in books)).hexdigest()


def link(view,market,store,books,raw):
    def check(ok):
        if not ok:
            raise ReportError('Сверьте комплект, продажи, возвраты и акт качества. Итог не подтверждён.')
    def number(v):
        check(str(v).isdigit() and len(str(v))<=9)
        return int(v)
    sheets=read_xlsx(raw)
    check(len(sheets)==1)
    rows=sheets[0].rows
    check(2<len(rows)<=5002)
    check(rows[0][1]==dict(enumerate([TITLE,market,str(store),digest(books)],1)))
    check(rows[1][1]==dict(enumerate(FIELDS,1)))
    source={r['key']:r for r in view['returns75']['rows']}
    result,counts,lots,plans=[],{}, {},{}
    for line,row in rows[2:]:
        check(set(row)==set(range(1,len(FIELDS)+1)))
        key,period,sku,lot,supplier,sold,reason,review,damage,markdown,paid,liable,*opts=[row[i] for i in range(1,len(FIELDS)+1)]
        r=source.pop(key,None)
        check(r and r['period']==period and r['sku']==sku and r['reverse'] is not None)
        check(all(isinstance(v,str) and 0<len(v.strip())<=80 for v in (lot,supplier,reason,review)))
        check(liable in ('да','нет') and (not r['reason'] or reason==r['reason']))
        sold,damage,markdown,paid=map(number,(sold,damage,markdown,paid))
        check(not (damage and markdown) and paid<=damage+markdown+r['reverse'])
        group=(sku,period,lot)
        counts[group]=counts.get(group,0)+1
        check(counts[group]<=sold and lots.setdefault(group,(supplier,sold))==(supplier,sold))
        options=[dict(name=name,cost=number(opts[i*2]),prevented=number(opts[i*2+1])) for i,name in enumerate(OPTIONS)]
        check(plans.setdefault((sku,period),options)==options)
        result.append(dict(r,reason=None if reason=='—' else reason,review=None if review=='—' else review,
            sold=sold,lot=lot,supplier=supplier,damage=damage,markdown=markdown,reimbursed=paid,
            liable=liable=='да',options=options,refs=r['refs']+[f'Файл {len(books)+1}, лист 1, строка {line}']))
    check(not source)
    for (sku,period),plan in plans.items():
        n=sum(v for k,v in counts.items() if k[:2]==(sku,period))
        check(all(o['prevented']<=n for o in plan))
    return result


def preview76(market,store,raw_books,selected,*,reviewed_path):
    books=list(raw_books)
    last=read_xlsx(books[-1])[0].rows if books else []
    act=books.pop() if last and last[0][1].get(1)==TITLE else None
    view=build_configured_intake_preview(market,store,books,selected,reviewed_path=reviewed_path)
    if act:
        view['quality76']=link(view,market,store,books,act)
        view['documentReview']['documents'].append(dict(index=len(books)+1,status='accepted',periods=[],
            form='Акт качества',note='Учебная сверка. Не входит в начисления.'))
        view['intake']['files']+=1
    return view

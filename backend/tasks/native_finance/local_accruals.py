"""Comparison over two already admitted statements, or local offline input."""
from collections import Counter
from decimal import Decimal
from . import ozon
from .model import money, norm, single_header
from .xlsx import ReportError, read_xlsx

def extract(raw):
    sheets = read_xlsx(raw, local_large=True)
    if len(sheets)!=1:
        raise ReportError('Нужен один лист начислений Ozon.')
    sheet=sheets[0]
    if len(sheet.rows)<3 or len([v for v in sheet.rows[0][1].values() if v])!=1:
        raise ReportError('Проверьте шапку и период начислений.')
    _, span=ozon._coverage(sheet.rows[:1],monthly=False)
    if not span or not norm(next(v for v in sheet.rows[0][1].values() if v)).startswith('период:'):
        raise ReportError('Нужен период в первой строке без фильтров.')
    return _entries(sheet, span, 1, sheet.rows[2:])


def _entries(sheet, span, start, rows):
    header=sheet.rows[start][1]
    def column(names):
        found=[c for c,v in header.items() if norm(v) in names]
        if len(found)!=1:
            raise ReportError('Нужны исходные колонки отчёта по начислениям Ozon.')
        return found[0]
    for label in (ozon._ID,ozon._GROUP,'SKU'):
        column({norm(label)})
    booked=column({norm(ozon._BOOKED)})
    kind=column({norm(ozon._KIND)})
    final=column(ozon._FINAL)
    daily={}
    entries=[]
    sku=column({'sku'})
    candidates = [i for i,label in header.items() if norm(label) in {"группа товаров","категория товара"}]
    category = candidates[0] if len(candidates)==1 else None
    families = {}
    units=column({'количество'}) if any(norm(v)=='количество' for v in header.values()) else None
    for n,r in rows:
        day=ozon._booking_day(sheet.source_date(r.get(booked)))
        label=r.get(kind)
        if not day or not span[0]<=day<=span[1] or not isinstance(label,str) or not label.strip() or '\x00' in label:
            raise ReportError(f'Проверьте дату и тип начисления в строке {n}.')
        amount=money(r.get(final))
        offset=(day-span[0]).days
        daily.setdefault(offset,Counter())[label.strip()]+=amount
        code=str(r.get(sku) or '').strip()
        qty=r.get(units)
        if code:
            family = str(r.get(category) or '').strip()
            families.setdefault(code,set()).add(family)
        entries.append((offset,(label.strip(),code if '\x00' not in code else '',amount,n,
                                qty if isinstance(qty,Decimal) else None)))
    return span,daily,entries,families

def compare(files):
    if len(files)!=2:
        raise ReportError('Выберите два отчёта по начислениям одного магазина.')
    return _compare([extract(f) for f in files])


def admitted_pair(books):
    """Optional breakdown; do not reinterpret a refused book or re-open raw XLSX."""
    extracted = []
    documents = []
    for _, sheets in books:
        if len(sheets) != 1:
            return None
        sheet = sheets[0]
        hit = single_header(sheet, (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND))
        if not hit:
            return None
        start, _ = hit
        preamble = sheet.rows[:start]
        metadata = [row for _, row in preamble if row]
        if any(norm(row[min(row)]).rstrip(':') not in {'id магазина', 'client id'}
               and (len(row) != 1 or not norm(row[min(row)]).startswith(
                   ('период:', 'отчет по начислениям за период', 'отчетный период', 'период отчета')))
               for row in metadata):
            return None
        _, span = ozon._coverage(preamble, monthly=False)
        check = ozon.reconcile_accruals(sheet)
        if not span or not check or check.reported_total not in (None, check.total):
            return None
        rows = [(n,r) for n,r in sheet.rows[start+1:] if any(v not in (None,'') for v in r.values())]
        if check.reported_total is not None:
            rows.pop()
        item = _entries(sheet, span, start, rows)
        if len(rows) != check.rows or sum(v[2] for _,v in item[2]) != check.total:
            return None
        extracted.append(item)
        # Only admitted accounting fields; no customer, order or payment identifiers.
        header=sheet.rows[start][1]
        def find(names):
            ids=[i for i,v in header.items() if norm(v) in names]
            return ids[0] if len(ids)==1 else None
        article=find({'артикул','артикул продавца'})
        title=find({'название товара','наименование товара'})
        events=[]
        for (day,(kind,sku,amt,line,qty)),(_,record) in zip(item[2],rows):
            if kind=='Сумма реализации' and (not sku or not qty or qty<=0 or qty>1000000 or qty!=int(qty) or amt<=0):
                break
            events.append([day+1,kind,sku,int(qty) if kind=='Сумма реализации' else 0,int(amt*100),line,
                           str(record.get(article) or ''),str(record.get(title) or '')])
        else:
            documents.append(dict(month=span[0].isoformat(),days=(span[1]-span[0]).days+1,result=events))
    from .owner_profit import direct_pair
    result = _compare(extracted)
    direct = direct_pair(extracted)
    if not direct:
        from .owner_profit import booking_field
        issues=[]
        for span,_,entries,_ in sorted(extracted,key=lambda x:x[0]):
            for _,(kind,sku,amt,line,qty) in entries:
                field=booking_field(kind)
                reason=('неизвестный вид начисления' if not field else
                        'нет SKU' if not sku else
                        'нет корректного количества' if field=='sales' and (not qty or qty<=0 or qty>1000000 or qty!=int(qty)) else
                        'проверьте знак операции' if (amt<=0 if field=='sales' else amt>0) else None)
                if reason:
                    issues.append(f'{span[0]:%Y-%m} · строка {line}: {reason}.')
                if len(issues)>=5:break
            if len(issues)>=5:break
        result['skuIssues']=issues or ['Сверьте наличие продаж по каждому SKU за оба периода.']
    if len(documents)==2 and sum(len(d['result']) for d in documents)<=100000:
        result['reference388']=sorted(documents,key=lambda d:d['month'])
    if direct:
        result['bookedSku'] = direct
    return result


def _compare(extracted):
    a,b=sorted(extracted,key=lambda x:x[0])
    if a[0][1]>=b[0][0]:
        raise ReportError('Периоды пересекаются. Выберите разные выгрузки.')
    length=min((end-start).days+1 for (start,end),*_ in (a,b))
    def fmt(x):
        return f'{x:,.2f}'.replace(',',' ').replace('.',',')+' ₽'
    def collect(book):
        c=Counter()
        for i,charges in book[1].items():
            if i<length:
                c.update(charges)
        return c
    x,y=map(collect,(a,b))
    def row(name,p,q):
        return [name,fmt(p),fmt(q),('+' if q>p else '')+fmt(q-p),
                f'{(q-p)*Decimal(100)/p:+.2f} %'.replace('.',',') if p>0 else '—']
    delivery_labels={
            'логистика','обратная логистика','логистика - отмена начисления',
            'обратная логистика - отмена начисления'}
    def logistics(c):
        return -sum(v for k,v in c.items() if norm(k) in delivery_labels)
    costs=[(k,-x[k],-y[k]) for k in x.keys()|y.keys() if min(x[k],y[k])<0 and max(x[k],y[k])<=0]
    costs.sort(key=lambda t:(t[1]-t[2],t[0]))
    from .expense_drivers import drivers
    from .sku_deltas import ranking
    from .seller_economics import economics
    from datetime import timedelta
    windows=[[v for i,v in book[2] if i<length] for book in (a,b)]
    delivery_refs=[]
    for book,window in zip((a,b),windows):
        lines=[str(line) for label,_,_,line,_ in window if norm(label) in delivery_labels]
        if lines:
            delivery_refs.append(f'{book[0][0]:%m.%Y} · строки '+', '.join(lines[:6])+(' …' if len(lines)>6 else ''))
    breakdown = _breakdown(a,b,length,fmt)
    sales={}
    for label,sku,amt,line,qty in windows[1]:
        if sku and norm(label)=='сумма реализации':
            rec=sales.setdefault(sku,[0,0])
            rec[0]+=amt
            rec[1]=rec[1]+int(qty) if rec[1]!=None and qty and 0<qty<=1000000 and qty==int(qty) and amt>0 else None
    basis={sku:[str(int(amt*100)),str(qty)] for sku,(amt,qty) in sorted(sales.items()) if qty}
    from .commission_436 import settlement
    from .delivery_436 import investigate
    from .returns_436 import performance
    from .concentration_460 import concentration
    from .reverse_460 import reverse
    from .unit_460 import unit
    from .portfolio_484 import portfolio
    from .general_508 import general
    from .ad_508 import advertising
    from .leaders_508 import leaders
    ranked=ranking(*windows)
    investigate(*windows,ranked['items'])
    growth=drivers(*windows)
    # A reduction in credits is not a new debit. Rank debit rows only.
    rising=[r for r in growth['bridge'] if r[-1].startswith('+')]
    return dict(drivers=growth,deliveryRefs=delivery_refs,rank=ranked,economy=economics(*windows),basis=basis,
        largest=rising[0] if rising else None,
        settlement=settlement(*windows),performance=performance(*windows),
        concentration=concentration(*windows),reverse=reverse(*windows),unit=unit(*windows),
        portfolio=portfolio(*windows),
        general=general(*windows),ads=advertising(*windows),leaders=leaders(*windows),
        adjustment=str(int(sum(amount for label,_,amount,_,_ in windows[1]
                               if norm(label)=='пересчет стоимости услуг')*100)),
        breakdown=breakdown,
        dates=[f'{s:%d.%m}–{s+timedelta(days=length-1):%d.%m.%Y}' for (s,_),*_ in (a,b)],
        days=length,periods=[s.strftime('%d.%m.%Y') for (s,_),*_ in (a,b)],
        reports=[f'{s:%d.%m.%Y} — {e:%d.%m.%Y} · {len(n)} строк · {fmt(sum(sum(d.values()) for d in data.values()))}'
                 for (s,e),data,n,_ in (a,b)],
        totals=[row('Логистика с учётом отмен',logistics(x),logistics(y)),
                row('Сумма начислений',sum(x.values()),sum(y.values()))],
        costs=[row(*t) for t in costs],
        other=[row(k,x[k],y[k]) for k in sorted(x.keys()|y.keys()) if max(x[k],y[k])>0])


def _breakdown(a,b,length,fmt):
    from datetime import timedelta
    from collections import defaultdict
    groups = defaultdict(lambda: [0,0])
    weeks = [[0,0] for _ in range(length//7)]
    refs = defaultdict(list)
    for i,book in enumerate((a,b)):
        for day,(_,sku,value,line,_) in book[2]:
            if day >= length:
                continue
            labels = a[3].get(sku,set()) | b[3].get(sku,set())
            group = ('Группа: '+next(iter(labels)) if len(labels)==1 and '' not in labels
                     else 'Без однозначной группы')
            groups[group][i] += value
            for k in (group, day//7):
                bucket = refs[k,i]
                if len(bucket)<4:
                    bucket.append(line)
            if day//7<len(weeks):
                weeks[day//7][i] += value
    def item(label, key, amounts):
        x,y = amounts
        return dict(label=label,before=fmt(x),after=fmt(y),delta=fmt(y-x),
                    amount=fmt(y-x),detail=f'{fmt(x)} → {fmt(y)}',
                    refs=[f'{book[0][0]:%d.%m.%Y} · строки '+', '.join(map(str,refs[key,i]))
                          for i,book in enumerate((a,b)) if refs[key,i]])
    def dates(start,j):
        day = start + timedelta(days=7*j)
        return f'{day:%d.%m}–{day+timedelta(days=6):%d.%m}'
    weekly=[item(' / '.join(dates(book[0][0],j) for book in (a,b)),j,v) for j,v in enumerate(weeks)]
    by_group=[item(k,k,v) for k,v in sorted(groups.items(),key=lambda x:(x[1][1]-x[1][0],x[0]))]
    return dict(weeks=weekly,groups=by_group)

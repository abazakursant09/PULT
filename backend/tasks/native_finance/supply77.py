"""Local synthetic intake. Planning assumptions never enter accounting totals."""
from .quality76 import preview76
from .docs77 import parse77
from .xlsx import read_xlsx, ReportError

TITLE='Учебные условия закупки'
HEADER=['SKU','Партия','Поставщик','Лимит годных','Бюджет SKU, коп','Нужно','Доход до закупки, коп','Цель, коп']


def require(ok):
    if not ok:
        raise ReportError('Сверьте партии, поставщика, объём продаж и условия закупки.')


def join77(view, market, store, pair, plan, offset):
    period=max(view['intake']['periods'])
    docs=parse77(pair,market,store,period,offset)
    sheets=read_xlsx(plan)
    require(len(sheets)==1)
    rows=sheets[0].rows
    require(len(rows)==len(docs)+2 and docs)
    require(rows[0][1]==dict(enumerate([TITLE,market,str(store),period],1)))
    require(rows[1][1]==dict(enumerate(HEADER,1)))
    params,terms={},{}
    for line,cells in rows[2:]:
        require(set(cells)==set(range(1,9)))
        key=tuple(cells[i] for i in (1,2,3))
        values=[str(cells[i]) for i in range(4,9)]
        require(key not in params and all(n.isascii() and n.isdigit() and len(n)<=9 for n in values))
        cap,budget,need,net,target=map(int,values)
        require(terms.setdefault(key[0],values[1:])==values[1:])
        params[key]=dict(capacity=cap,budget=budget,need=need,net=net,target=target,line=line)
    groups={}
    for item in view.get('quality76',[]):
        if item['period']==period:
            groups.setdefault((item['sku'],item['lot'],item['supplier']),[]).append(item)
    used=set()
    for doc in docs:
        key=doc['sku'],doc['lot'],doc['supplier']
        require(key in params and key in groups and (key[0],key[2]) not in used)
        used.add((key[0],key[2]))
        evidence=groups.pop(key)
        require(evidence[0]['sold']<=doc['units']-doc['short']-doc['defects'])
        info=params.pop(key)
        line=info.pop('line')
        loss=sum(x['reverse']+x['damage']+x['markdown']-x['reimbursed'] for x in evidence)
        doc.update(**info,returns=len(evidence),loss=loss)
        doc['refs']=list(dict.fromkeys([*doc['refs'],f'Файл {offset+3}, лист 1, строка {line}',
            *(ref for x in evidence for ref in x['refs'])]))
    require(not groups and not params)
    return docs


def preview77(market,store,raw_books,selected,*,reviewed_path):
    books=list(raw_books)
    last=read_xlsx(books[-1])[0].rows if books else []
    if not last or last[0][1].get(1)!=TITLE:
        return preview76(market,store,books,selected,reviewed_path=reviewed_path)
    require(len(books)>=5)
    view=preview76(market,store,books[:-3],selected,reviewed_path=reviewed_path)
    offset=len(books)-3
    view['suppliers77']=join77(view,market,store,books[-3:-1],books[-1],offset)
    for i in range(1,4):
        view['documentReview']['documents'].append(dict(index=offset+i,status='accepted',periods=[],
            form='Документ поставщика' if i<3 else 'Условия закупки',note='Учебный разбор без повторного начисления.'))
    view['intake']['files']+=3
    return view

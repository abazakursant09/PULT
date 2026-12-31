"""Additional items on an already admitted XLSX set. Never infer a fee from a payout gap."""
from collections import Counter, defaultdict
from decimal import Decimal
from . import sku_basis_wb as wb, return_basis_wb as returns, wb_weekly
from .model import norm
from .xlsx import ReportError

def cents(raw):
    amount=Decimal(''.join(str(raw).replace('₽','').replace('−','-').replace(',','.').split()))*100
    if not amount.is_finite() or abs(amount)>10**14 or amount!=int(amount):
        raise ValueError()
    return int(amount)

def wb_rows(books,store,notes=None):
    from .expense_audit import rub
    if notes is None: notes=[]
    summaries,details=wb._read_documents(books,store)
    wb._scope(summaries,details)
    lines=list(returns._lines(summaries,details))
    ops=Counter(x.operation for x in lines)
    sales=Counter(x.identity for x in lines if x.role=='продажа')
    checked=returns._fee_controls(books,details)['withholdings']
    fields=[('Стоимость хранения','Хранение'),('Стоимость обработки товара','Обработка / приёмка'),('Прочие удержания/выплаты','Удержания')]
    shared=defaultdict(int)
    controls={}
    missing=set()
    for sheets in books.values():
        for sheet in sheets:
            docs=wb_weekly.statement_lines(sheet)
            if not docs: continue
            head,_=wb.wb._header(sheet,wb_weekly._BASE)
            for doc,(_,row) in zip(docs,wb._body(sheet,head),strict=True):
                if doc['statement'] not in details:
                    continue
                for label,name in fields:
                    col=wb._column(sheet.rows[head][1],norm(label))
                    if col and row.get(col) not in (None,''):
                        controls[doc['statement'],name]=cents(row[col])
                def amount(name):
                    idx=wb._column(sheet.rows[head][1],norm(name))
                    return cents(row[idx]) if idx and row.get(idx) not in (None,'') else None
                penalty=amount('Общая сумма штрафов')
                if penalty is None:
                    missing.add('штрафы')
                elif penalty:
                    shared['Штрафы']+=penalty
                costs=[amount(name) for name in ('Стоимость доставки','Стоимость хранения','Стоимость обработки товара','Общая сумма штрафов','Прочие удержания/выплаты')]
                gross,net=amount('К перечислению за товар'),amount('Итого к оплате')
                if None in [gross,net,*costs]:
                    missing.add('итог недельной сводки')
                else:
                    delta=gross-sum(costs)-net
                    if delta:
                        missing.add('итог недельной сводки')
                    notes.append(f"WB № {doc['statement']} · по статьям {rub(gross-sum(costs))} · к оплате {rub(net)} · разница {rub(delta)}.")
    assigned=defaultdict(lambda:defaultdict(int))
    for doc,(_,sheet,head,_,body) in details.items():
        header=sheet.rows[head][1]
        rows=dict(body)
        col_fee=wb._column(header,norm('Удержания'))
        col_kind=wb._column(header,norm('Виды логистики, штрафов и корректировок'))
        col_comp=wb._column(header,norm('Компенсация скидки по программе лояльности'))
        def signed(col,ads=False):
            return sum(cents(r[col]) for r in rows.values() if col and r.get(col) not in (None,'') and
                       (not ads or norm(r.get(col_kind)) in ('вб.продвижение','вб продвижение')))
        fee,ads,comp=signed(col_fee),signed(col_fee,True),signed(col_comp)
        control=controls.get((doc,'Удержания'))
        if control is None or fee!=control or not col_fee:
            missing.add('детализация удержаний')
        notes.append(f'№ {doc} · удержания в детализации: '+(rub(fee) if col_fee else 'нет колонки')+
                     ' · в сводке: '+(rub(control) if control is not None else 'нет суммы')+
                     (' · продвижение по детализации '+rub(ads) if ads else '')+'.')
        if comp:
            notes.append(f'№ {doc} · компенсация лояльности {rub(comp)}. Отдельно к перечислению не прибавляем.')
            missing.add('включение компенсации в перечисление')
        for label,name in [('Хранение','Хранение'),('Услуга по обработке товара','Обработка / приёмка'),('Удержания','Удержания')]:
            col=wb._column(header,norm(label))
            key=doc,name
            if key not in controls or not col:
                missing.add(name)
                if key in controls:
                    shared[name]+=controls[key]
                continue
            values=[]
            for x in lines:
                if x.doc!=doc or not col: continue
                raw=rows[x.number].get(col)
                if raw in (None,''):continue
                n=cents(raw)
                if not n:continue
                valid=x.identity and sales[x.identity]==1 and x.operation and ops[x.operation]==1
                if name=='Удержания':
                    valid=valid and doc in checked and x.other_amount is not None
                values.append((x.sku,n,valid))
            if sum(n for _,n,_ in values)!=controls[key] or not all(ok for _,_,ok in values):
                shared[name]+=controls[key]
                missing.add(name)
                continue
            for sku,n,_ in values:assigned[sku][name]+=n
    return assigned,shared,missing


def ym_rows(books,month,proof_data=None):
    from . import yandex as ym, sku_basis_ym as pay, explain_ym
    from .model import identifier,single_header
    from .ym_evidence import _CATEGORY,_SERVICES
    reports=[(ym.parse_workbook(sheets),sheets) for sheets in books.values()]
    services=[s for r,s in reports if r.format=='ym_services' and r.scope==month and r.reported_total==r.total]
    ledgers=[(r,s) for r,s in reports if r.format=='ym_netting' and r.scope==month and r.reported_total==r.total]
    if len(services)!=1 or len(ledgers)!=1: raise ValueError()
    proof=explain_ym._buyer_refs([r for r,_ in reports if r.format=='ym_orders'])
    ledger,sheets=ledgers[0]
    payments=explain_ym._buyer_refs([ledger])
    assigned=defaultdict(lambda:defaultdict(int))
    shared=defaultdict(int)
    missing=set()
    paid=Counter()
    transactions=list(pay._transactions(sheets))
    if proof_data is not None:
        proof_data.extend([ledger,ym.parse_workbook(services[0]),transactions])
    for _,valid,_,key,src,kind,v,_,_ in transactions:
        if valid and src==pay._BUYER and kind=='начисление' and None not in key and proof.get(key)==payments.get(key)==[v]:
            paid[key[:2]]+=1
    adjustments=defaultdict(list)
    for _,valid,_,key,src,kind,v,_,_ in transactions:
        if src in (pay._BUYER,pay._RETURN,'оплата услуг маркета'):continue
        category=src.replace('возврат компенсации за ','компенсация за ',1)
        if not valid or None in key or paid[key[:2]]!=1 or category not in ym._OTHER_SOURCES or not category.startswith('компенсация за '):
            missing.add('прочие платежи')
            continue
        adjustments[key,category].append(-cents(v) if kind=='начисление' else abs(cents(v)))
    if any(sum(vals)>0 or sum(n<0 for n in vals)!=1 for vals in adjustments.values()):
        missing.add('компенсации')
    if not missing:
        for (key,_),vals in adjustments.items():
            assigned[key[1]]['Компенсации со сторно']+=sum(vals)
    labels={k:t for k,t,_ in _SERVICES}
    charges=defaultdict(list)
    for sheet in services[0]:
        signed={}
        if ym._service_part(sheet,ym._Coverage(),signed_lines=signed) is None:continue
        start,_=single_header(sheet,(ym._STORE,ym._ACT))
        head=sheet.rows[start][1]
        cols=[ym._column(head,k) for k in ('Номер заказа',ym._SKU)]
        records=dict(sheet.rows)
        for name,entries in signed.items():
            if name in ('доставка','доставка покупателю','обратная логистика'):continue
            for n,v in entries:
                row=records[n]
                try:
                    pair=tuple(identifier(row.get(c)) for c in cols)
                except ReportError:
                    pair=(None,None)
                charges[pair,name].append(cents(v))
    for (pair,name),values in charges.items():
        category=_CATEGORY.get(name)
        title=labels.get(category,'Прочие услуги')
        if not category or paid[pair]!=1 or len(values)!=1 or values[0]<0 or category=='ym_service_logistics':
            missing.add(title)
            shared[title]+=sum(values)
        else:assigned[pair[1]][title]+=values[0]
    return assigned,shared,missing


def project(market,store,books,preview):
    basis=preview.get('skuBasis') or {}
    logistics=preview.get('skuLogistics') or {}
    notes=[]
    proof_data=[]
    if market=='ozon':
        from .expense_audit import ozon_notes
        return dict(items=[],notes=ozon_notes(books)+(preview.get('comparison') or {}).get('skuIssues',[]))
    if not basis.get('rows'):return dict(items=[],notes=[])
    if market=='wildberries':
        assigned,shared,missing=wb_rows(books,store,notes)
        notes.sort()
        notes.append('WB уже вычел комиссию из перечисления. Повторно её не списываем.')
    else:
        assigned,shared,missing=ym_rows(books,basis['period'],proof_data)
    for title,value in sorted(shared.items()):
        notes.append(f'{title} · вне SKU: {Decimal(value)/100:.2f} ₽'.replace('.',','))
    goods={r['sku']:r for r in basis['rows']}
    items=[]
    for row in logistics.get('rows',[]):
        sku=row['sku']
        if (not row.get('refs') or row.get('status') not in ('crossed','deeper','reduced','no-drop')
                or not row.get('after') or not basis.get('period') or logistics.get('period')!=basis['period']):
            continue
        if sku not in goods or cents(row['before'])-cents(row['drag'])!=cents(row['after']):raise ValueError()
        if not goods[sku].get('refs') or cents(goods[sku]['realization'])!=cents(row['before']):
            missing.add('реализация по SKU')
            continue
        items.append(dict(sku=sku,amount=cents(row['before']),delivery=cents(row['drag']),
                          fees=dict(assigned[sku]),period=basis['period'],qty=goods[sku].get('retainedUnits'),
                          limited=True))
    complete_rows=(len(items)==len(goods)==len(basis['rows'])==len(logistics.get('rows',[]))
                   and {r['sku'] for r in items}==set(goods)
                   and logistics.get('unmatched')==0)
    if not complete_rows:
        missing.add('охват SKU и логистики')
    if proof_data:
        from .expense_audit import ym_check
        ym_check(*proof_data,items,shared,missing,notes)
    if missing:
        notes.append('Проверить отдельно: '+', '.join(sorted(missing))+'. Не распределяем между товарами.')
    else:
        for item in items:
            item['limited']=False
    audit=dict(items=items,notes=notes)
    # Keep control totals outside SKU allocation. Never infer them from display strings.
    audit['owner']=dict(period=basis['period'],shared=str(sum(shared.values())),
                        covered=complete_rows and not missing,
                        gaps=sorted(missing))
    if market=='wildberries':
        rows=(preview.get('returnBasis') or {}).get('rows',[])
        if rows:
            audit['returns']=[{k:r.get(k) for k in ('sku','saleOn','saleKey','key','returnedUnits','period')} for r in rows]
    return audit


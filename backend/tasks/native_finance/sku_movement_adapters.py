"""Use the existing checked report layouts; do not infer shop, periods or charges."""
from calendar import monthrange
from collections import Counter, defaultdict
from datetime import date, timedelta
from decimal import Decimal as D
import re

from . import explain_wb, note_ym, wb, wb_weekly
from .model import identifier, money, norm
from .xlsx import ReportError, read_xlsx
from .sku_movement import Product, Window, compare_windows, gap
from .sku_charges import Charge, Ledger, attested, key, summarize


_WB_BASIS = "К перечислению за товар после возвратов, без отдельных удержаний"
_YM_BASIS = "Подтверждённые платежи покупателей за вычетом связанных возвратов"


def _loc(source, rows):
    preview = ", ".join(map(str, rows[:4]))
    return f"{source}, строки {preview}" + (f" и ещё {len(rows)-4}" if len(rows) > 4 else "")


def _column(header, *labels):
    cols = [c for c,v in header.items() if norm(v) in labels]
    if len(cols) > 1:
        raise ReportError("Неоднозначная колонка в детализации расходов по SKU.")
    return cols[0] if cols else None


def _ledger(source, candidates, unlinked):
    repeats = Counter(signature for signature,_ in candidates)
    ambiguous = {(row.sku,row.category) for sig,row in candidates if repeats[sig] > 1}
    rows = tuple(row for _,row in candidates if (row.sku,row.category) not in ambiguous)
    return Ledger(source,rows,unlinked+len(candidates)-len(rows))


def _wb_charges(sheet, head, cols, products, statement):
    header = sheet.rows[head][1]
    posting = _column(header,"srid")
    shipping = _column(header,"услуги по доставке товара покупателю")
    if shipping is None:
        return Ledger(f"Детализация WB № {statement}")
    pairs = defaultdict(set)
    for _,row in sheet.rows[head+1:]:
        if norm(row.get(cols[wb._REASON])) in {"продажа","возврат"} and (p := key(row.get(posting))):
            pairs[p].add(key(row.get(cols[wb._SKU])))
    candidates = []
    lost = 0
    for n,row in sheet.rows[head+1:]:
        if norm(row.get(cols[wb._REASON])) not in {"логистика","доставка"} or row.get(shipping) in (None,""):
            continue
        amount = money(row[shipping])
        if not amount:
            continue
        sku,p = key(row.get(cols[wb._SKU])),key(row.get(posting))
        # A negative delivery tariff is not sign evidence for a native reversal.
        if amount < 0 or norm(row.get(cols[wb._TYPE])) or not attested(sku,p,products,pairs):
            lost += 1
            continue
        candidates.append(((sku,p,amount),Charge(sku,"Логистика",-amount,n,p)))
    return _ledger(f"Детализация WB № {statement}",candidates,lost)


def _wb_shop_columns(header):
    return [(c,"shop" if norm(value)=="id магазина" else "cabinet")
            for c,value in header.items() if norm(value) in {"id магазина","id кабинета"}]


def _wb_shop(columns, row):
    # Legal-entity names and seller IDs are not necessarily shop identifiers.
    # Keep identifier namespaces distinct.
    ids = set()
    for c,namespace in columns:
        if row.get(c) in (None,""):
            continue
        ident = str(row[c])
        if not re.fullmatch(r"[1-9]\d{0,31}",ident):
            raise ReportError("Реквизит магазина WB имеет неподдерживаемый формат.")
        ids.add((namespace,ident))
    if len(ids) > 1:
        raise ReportError("В документе WB неоднозначный реквизит магазина.")
    return next(iter(ids),None)


def _looks_weekly(raw):
    # Select originals by header, not filename. Also send incomplete but identifiable
    # WB headers to the strict parser; do not silently discard a conflicting book.
    for sheet in read_xlsx(raw):
        for _, row in sheet.rows[:40]:
            labels = {norm(v) for v in row.values()}
            numbered = bool(labels & wb._REPORT_LABELS)
            typed = "тип отчета" in labels
            goods = norm(wb._CONTROL) in labels
            if (goods and (numbered or typed or {"итого к оплате", "стоимость доставки"} <= labels)
                    or numbered and typed and labels.intersection({"итого к оплате", "стоимость доставки"})):
                return True
    return False


def wb_movement(books):
    summaries = [book for book in books if _looks_weekly(book)]
    if not summaries:
        return gap("Нужны недельные сводки WB и детализации к ним за две соседние недели.", _WB_BASIS)
    explain_wb._documents(summaries)  # Reject competing summaries of the same original document.
    spans = {}
    real_spans = {}
    for book in summaries:
        for sheet in read_xlsx(book):
            lines = wb_weekly.statement_lines(sheet)
            if not lines:
                continue
            head,_ = wb._header(sheet,wb_weekly._BASE)
            shop_columns = _wb_shop_columns(sheet.rows[head][1])
            rows = (r for _,r in sheet.rows[head+1:] if any(v not in (None,"") for v in r.values()))
            for line,row in zip(lines,rows,strict=True):
                start = date.fromisoformat(line["start"])
                end = date.fromisoformat(line["end"])
                if line["kind"] != "Основной":
                    continue
                entry = (start,end,D(line["goods"]),_wb_shop(shop_columns,row))
                real_spans[line["statement"]] = entry
                if start.weekday() == 0 and end == start+timedelta(days=6):
                    spans[line["statement"]] = entry
    if not spans:
        return gap("Нужны основные сводки WB за полные недели с понедельника по воскресенье.", _WB_BASIS)
    selected = {}
    for book in books:
        if book in summaries:
            continue
        for sheet in read_xlsx(book):
            detail = wb.reconcile(sheet)
            if detail is None or detail.scope not in spans:
                continue
            start,end,control,summary_shop = spans[detail.scope]
            if (detail.scope in selected or wb_weekly._detail_period(detail,None) != f"{start}/{end}"
                    or detail.total != control):
                return gap("Детализация WB не сошлась со сводкой по номеру, периоду или сумме за товар, либо есть две версии.", _WB_BASIS)
            head,cols = wb._header(sheet,(wb._TYPE,wb._REASON,wb._GOODS,wb._SKU))
            shop_columns = _wb_shop_columns(sheet.rows[head][1])
            detail_shops = {_wb_shop(shop_columns,row) for _,row in sheet.rows[head+1:]
                            if any(v not in (None,"") for v in row.values())} - {None}
            if len(detail_shops)>1 or (summary_shop and detail_shops and detail_shops != {summary_shop}):
                return gap("Реквизит магазина в детализации WB не совпал со сводкой.", _WB_BASIS)
            selected[detail.scope] = (start,end,summary_shop or next(iter(detail_shops),None),sheet,head,cols)
    if len(selected)<2:
        # A long summary is not a request for all its detail documents. If one
        # detail is already present, point to its possible adjacent statements.
        neighbours = {n for a,b,*_ in selected.values() for n in (a-timedelta(days=7),b+timedelta(days=1))}
        candidates = [f"№ {doc} за {s:%d.%m.%Y}–{e:%d.%m.%Y}" for doc,(s,e,_,shop) in sorted(spans.items(),key=lambda x:x[1][0])
                      if doc not in selected and s in neighbours and (shop is None or any(x[2] in (None,shop) for x in selected.values()))]
        text = "Загрузите детализации двух соседних основных отчётов WB. В сводке нет разбивки по SKU."
        if candidates:
            text += " Возможные соседние отчёты: " + "; ".join(candidates[:6]) + "."
        return gap(text,_WB_BASIS)
    ordered = sorted(selected,key=lambda doc:(selected[doc][0],doc))
    calendar_pairs = [(a,b) for a in ordered for b in ordered if selected[b][0]==selected[a][1]+timedelta(days=1)]
    pairs = [(a,b) for a,b in calendar_pairs if selected[a][2] and selected[a][2]==selected[b][2]]
    if not calendar_pairs:
        return gap("Загруженные детализации не образуют двух соседних полных недель WB.",_WB_BASIS)
    if not pairs:
        return gap("Детализации сверены по документам, но общий магазин не подтверждён. Юрлицо не заменяет ID магазина или кабинета.",_WB_BASIS)
    if len(pairs)!=1:
        options = "; ".join(f"№ {a} и № {b}" for a,b in pairs[:5])
        return gap("Найдено несколько подходящих пар. Оставьте детали нужной пары: " + options + ".",_WB_BASIS)
    a_doc,b_doc = pairs[0]
    for doc in (a_doc,b_doc):
        start,end,shop,*_ = selected[doc]
        if any(other!=doc and a<=end and start<=b
               and (other_shop is None or other_shop[0]!=shop[0] or other_shop==shop)
               for other,(a,b,_,other_shop) in real_spans.items()):
            return gap("У выбранной недели WB есть пересекающийся основной отчёт. "
                       "Не считаю детализацию полным набором операций этой недели.",_WB_BASIS)
    found = {}
    expense = {}
    for doc in (a_doc,b_doc):
        start,end,shop,sheet,head,cols = selected[doc]
        amounts = defaultdict(lambda: {"Продажи":D(0), "Возвраты":D(0)})
        refs = defaultdict(lambda: defaultdict(list))
        for row_no,row in sheet.rows[head+1:]:
            reason = norm(row.get(cols[wb._REASON]))
            if reason not in {"продажа","возврат"}:
                continue
            sku = identifier(row.get(cols[wb._SKU]))
            if not re.fullmatch(r"[1-9]\d{0,19}",sku):
                return gap("В детализации WB есть продажи или возвраты без однозначного кода товара.",_WB_BASIS)
            name = "Продажи" if reason == "продажа" else "Возвраты"
            amounts[sku][name] += money(row[cols[wb._GOODS]]) * (1 if reason == "продажа" else -1)
            refs[sku][name].append(row_no)
        source = f"Детализация WB № {doc}"
        products = {k: Product(parts,{label: _loc(source,refs[k][label]) if refs[k][label]
                                      else f"{source}: в проверенной детализации нет строк этого типа для SKU"
                                      for label in parts}) for k,parts in amounts.items()}
        found[doc] = Window(("wb",repr(shop)),start,end,_WB_BASIS,products)
        expense[start] = _wb_charges(sheet,head,cols,products,doc)
    a,b = found[a_doc],found[b_doc]
    result = compare_windows(a,b,"Только товарные операции основных отчётов. Комиссия уже учтена в сумме за товар; "
                             "отдельные расходы показаны ниже и не входят в этот итог. Это не прибыль.")
    result["charges"] = summarize(expense[a.start],expense[b.start], sku=result.get("sku"), periods=(a.dates,b.dates),
                                  excluded=("Комиссия",), comparable=a.end+timedelta(days=1)==b.start,
                                  note="Комиссия уже учтена в сумме за товар и второй раз не вычитается. "
                                       "Логистика связана по паре SKU–Srid в детализации того же отчёта. "
                                       "Неизвестное удержание не считается рекламой.")
    return result


_YM_FEES = {"размещение товаров": "Комиссия", "размещение товаров на витрине": "Комиссия",
            "доставка": "Логистика", "доставка покупателю": "Логистика", "буст продаж": "Реклама"}


def ym_charges(payments, services, verified, sku):
    if len(payments) != 2 or not verified or any(not report.scope for report,_ in payments):
        return None
    ym = note_ym.ym
    ledgers = []
    periods = []
    for payment,_ in sorted(payments,key=lambda pair:pair[0].scope):
        periods.append(payment.scope)
        eligible = [(r,sheets) for r,sheets in services if r.scope == payment.scope
                    and r.external_store_id == payment.external_store_id and r.reported_total == r.total]
        if len(eligible) != 1:
            ledgers.append(None)
            continue
        refs = note_ym.ex._buyer_refs([payment])
        products = {r[1] for r in refs}
        orders = defaultdict(set)
        for order, item, _, _ in refs:
            orders[order].add(item)
        candidates = []
        lost = 0
        _, sheets = eligible[0]
        # Sheet numbering disambiguates sources inside the one approved workbook.
        # Only one independently named detail sheet can be combined here.
        classified = []
        for dimension,sheet in enumerate(sheets,1):
            hit = note_ym.single_header(sheet,(ym._STORE,ym._ACT))
            if not hit:
                continue
            h, cols = hit
            header = sheet.rows[h][1]
            name = _column(header,"услуга","название услуги","информация об услуге/услуга")
            cost = _column(header,"стоимость услуги","информация об услуге/стоимость услуги")
            if name is None or cost is None:
                continue
            posting = _column(header,"номер заказа","информация о заказах/номер заказа")
            item = _column(header,"ваш sku","информация о заказах/ваш sku")
            classified.append((dimension,sheet,h,cols,name,cost,posting,item))
        if not classified:
            ledgers.append(None)
            continue
        # Discard unclear duplicates even across tabs; never sum reports twice.
        for dimension,sheet,h,cols,name,cost,posting,item in classified:
            for n,row in sheet.rows[h+1:]:
                category = _YM_FEES.get(norm(row.get(name)))
                if not category:
                    continue
                p,k = key(row.get(posting)),key(row.get(item))
                value = money(row[cost])
                if not value:
                    continue
                if identifier(row.get(cols[ym._STORE])) != str(payment.external_store_id) or not attested(k,p,products,orders):
                    lost += 1
                    continue
                candidates.append(((k,p,norm(row.get(name)),str(row.get(cols[ym._ACT])),value),
                                   Charge(k,category,-value,f"лист {dimension} / {n}",p)))
        ledgers.append(_ledger("«По стоимости услуг» Яндекс Маркета",candidates,lost))
    return summarize(*ledgers, sku=sku, periods=periods,
                     note="Связаны только услуги с явными номером заказа и SKU, совпавшими с проверенным платежом. "
                          "Сторно не считается новым расходом. Без связанной строки сумма неизвестна; это не итог прибыли.")


def ym_movement(payments, orders, verified_links):
    if len(payments) != 2 or not verified_links:
        return gap("Нужны «О платежах» и «По заказам» за два соседних месяца с однозначно связанными платежами одного магазина.",
                   _YM_BASIS)
    (first, s1), (second, s2) = sorted(payments, key=lambda x:x[0].scope or "")
    if not first.scope or not second.scope or not first.external_store_id or first.external_store_id != second.external_store_id:
        return gap("Периоды или магазин Яндекс Маркета не подтверждены.", _YM_BASIS)
    ex = note_ym.ex
    before, after = ex._parts(first), ex._parts(second)
    net1, g1 = ex._trace(s1)
    net2, g2 = ex._trace(s2)
    if net1 & net2 or g1 is None or g2 is None:
        return gap("В платежах есть повторы между месяцами или операции без однозначного назначения.", _YM_BASIS)
    if g1 or before[1] or (after[1] and ex._refund_advice(first, second, before, after, g2, orders)[0] is None):
        return gap("Не все возвраты однозначно связаны с исходным платежом. Добавьте подтверждающие строки: "
                   "одной суммы возврата для связи недостаточно.", _YM_BASIS)
    if sum((sum(v) for v in g2.values()),D(0)) != -after[1]:
        return gap("Сумма связанных возвратов не покрывает контрольный итог возвратов.", _YM_BASIS)
    windows = []
    for report, sheets, refunds in ((first,s1,g1), (second,s2,g2)):
        sums = defaultdict(lambda: {"Платежи покупателей":D(0), "Возвраты платежей":D(0)})
        refs = ex._buyer_refs([report])
        for (_,sku,_,_), value in refs.items():
            sums[sku]["Платежи покупателей"] += value[0]
        for (_,sku,_,_), values in refunds.items():
            sums[sku]["Возвраты платежей"] -= sum(values)
        positions = defaultdict(lambda: defaultdict(list))
        ym = note_ym.ym
        for sheet in sheets:
            hit = note_ym.single_header(sheet, (ym._ID, ym._STORE, ym._AMOUNT, ym._TYPE, ym._DATE))
            if not hit:
                continue
            head, cols = hit
            header = sheet.rows[head][1]
            source = ym._column(header, ym._SOURCE)
            fields = [ym._column(header, n) for n in (ym._SHIP, ym._SKU, ym._BANK, ym._BANK_DATE)]
            seen = set()
            for n,row in sheet.rows[head+1:]:
                tx = identifier(row.get(cols[ym._ID]))
                if tx in seen:
                    continue
                seen.add(tx)
                origin = norm(row.get(source))
                if origin not in {"платеж покупателя","возврат платежа покупателя"}:
                    continue
                key = ym._payment_key(sheet, *(row.get(c) for c in fields))
                if origin == "платеж покупателя" and key in refs:
                    positions[key[1]]["Платежи покупателей"].append(n)
                if origin == "возврат платежа покупателя" and key in refunds:
                    positions[key[1]]["Возвраты платежей"].append(n)
        if any(value and not positions[sku][k] for sku,parts in sums.items() for k,value in parts.items()):
            return gap("Не удалось однозначно найти исходные строки по платежам или возвратам.", _YM_BASIS)
        products = {sku: Product(parts, {k: _loc("О платежах", positions[sku][k]) if positions[sku][k]
                                        else "О платежах: по сверённым данным строк этого типа нет"
                                        for k in parts}) for sku,parts in sums.items()}
        start = date.fromisoformat(report.scope+"-01")
        end = start.replace(day=monthrange(start.year,start.month)[1])
        windows.append(Window(("ym", report.external_store_id),start,end,_YM_BASIS,products))
    return compare_windows(*windows, "Это движение только по сверенным покупательским платежам и возвратам. "
                           "Компенсации, удержания, реклама и себестоимость здесь не входят в расчёт; это не прибыль.")

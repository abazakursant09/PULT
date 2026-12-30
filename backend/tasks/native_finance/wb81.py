"""Per-week WB settlement evidence, not profit or an allocation of store totals."""
from collections import Counter, defaultdict

from . import ads_review_wb as ads, return_basis_wb as returns, sku_basis_wb as basis
from . import sku_logistics_wb, wb, wb66, wb_weekly
from .item_bridge import cents
from .model import identifier, norm
from .xlsx import ReportError


def _one(values):
    return next(iter(values)) if len(values) == 1 else None


def _attributes(header, cells, attrs):
    for field, labels in (('barcode', ('баркод', 'штрихкод')), ('pack', ('количество в упаковке',)),
                          ('name', ('наименование товара', 'название товара', 'наименование'))):
        for col, label in header.items():
            if norm(label) not in labels or cells.get(col) in (None, ''):
                continue
            try:
                value = identifier(cells[col])
            except ReportError:
                value = None
            attrs[field].add(basis._positive_quantity(value) if field == 'pack' else value)


def _period(view, books, period, locations, stock):
    selected, store = wb66._period_books(books, period)
    summaries, details = basis._read_documents(selected, store)
    if not details or basis._scope(summaries, details) != period:
        return []
    products = wb66._project(view, selected, period)
    if not products:
        return []
    logistics = sku_logistics_wb.build(selected, store, dict(period=period, rows=basis._rows(details)))
    shipping = {r['sku']: cents(r['drag']) for r in logistics['rows']
                if r.get('drag') and r.get('refs') and r.get('status') != 'partial'}
    lines = list(returns._lines(summaries, details))
    reverse = {r['sku']: (cents(r['reverse']), r['operations']['reverse'])
               for r in logistics['rows'] if r.get('status') != 'partial' and r.get('refs')
               and r.get('reverse') is not None and (r.get('operations') or {}).get('reverse', 0) > 0}
    controls = returns._fee_controls(selected, details)['withholdings']
    sales = Counter(l.identity for l in lines if l.role == 'продажа')
    ids = Counter(l.operation for l in lines if l.operation)
    by_sku = defaultdict(list)
    for line in lines:
        if line.sku:
            by_sku[line.sku].append(line)
    summary_refs = {}
    for sheets in selected.values():
        for sheet in sheets:
            docs = wb_weekly.statement_lines(sheet)
            if docs:
                head, _ = wb._header(sheet, wb_weekly._BASE)
                for doc, (n, _) in zip(docs, basis._body(sheet, head), strict=True):
                    summary_refs[doc['statement']] = locations[id(sheet)] + str(n)
    tables = {doc: (sheet, sheet.rows[head][1], dict(body))
              for doc, (_, sheet, head, _, body) in details.items()}
    result = []
    for item in products:
        sku = item['sku']
        refs, attrs = [], defaultdict(set)
        qty = refunds = 0
        promotion = None
        disputed = False
        for line in by_sku[sku]:
            sheet, header, body = tables[line.doc]
            cells = body[line.number]
            refs.extend([locations[id(sheet)] + str(line.number), summary_refs[line.doc]])
            if line.role == 'продажа':
                _attributes(header, cells, attrs)
                qty = qty + line.units if qty is not None and line.units else None
            elif line.role == 'возврат' and refunds is not None:
                refunds += int(abs(line.amount) * 100)
            elif line.role == 'unclear':
                qty = refunds = None
            article = ads._column(header, ads._ARTICLE_COLUMNS)
            if norm(cells.get(article)) == norm(ads._ARTICLE):
                if (line.doc not in controls or not line.identity or sales[line.identity] != 1
                        or not line.operation or ids[line.operation] != 1 or line.other_amount is None):
                    disputed = True
                else:
                    promotion = (promotion or 0) + int(line.other_amount * 100)
        row = dict(sku=sku, period=period, barcode=_one(attrs['barcode']), pack=_one(attrs['pack']),
                   name=_one(attrs['name']), qty=qty, sales=item['sales'],
                   net=item['amount'] if item['complete'] else None,
                   ads=None if disputed or promotion is None or promotion < 0 else promotion,
                   logistics=shipping.get(sku), refunds=refunds, stock=stock.get((sku, period[-10:])),
                   refs=list(dict.fromkeys(refs)))
        if sku in reverse and refunds and qty is not None:
            row['returnFees83'], row['returnCount83'] = reverse[sku]
        labels = dict(barcode='Штрихкод', pack='Количество в упаковке', name='Название товара',
                      qty='Количество продаж', sales='Валовые продажи', net='Итог начислений по SKU',
                      ads='Реклама по SKU', logistics='Логистика', refunds='Возвраты', stock='Остаток на конец периода')
        row['missing'] = list(dict.fromkeys(item['missing'] + [v for k,v in labels.items() if row[k] is None]))
        result.append(row)
    return result


def project81(view, books):
    intake = view.get('intake') or {}
    if intake.get('market') != 'wildberries' or not books:
        return []
    positions = view.get('positions75') or {}
    locations = {id(sheet): f'Файл {positions.get(i, i)}, лист {j}, строка '
                 for i, sheets in enumerate(books.values(), 1) for j, sheet in enumerate(sheets, 1)}
    stock = {}
    signals = view.get('signals') or {}
    turnover = signals.get('turnover') or {}
    if turnover.get('status') == 'ok':
        for balance in turnover.get('balances', []):
            key = balance['sku'], balance['date']
            stock[key] = balance['units'] if key not in stock else None
    portfolio = signals.get('portfolio') or {}
    if portfolio.get('status') == 'ok':
        for item in portfolio.get('items', []):
            if item.get('market') != 'wildberries' or item.get('balance') is None:
                continue
            key = item['sku'], portfolio['end']
            if stock.setdefault(key, item['balance']) != item['balance']:
                stock[key] = None
    result = []
    for period in sorted(set(intake.get('periods') or [])):
        try:
            result.extend(_period(view, books, period, locations, stock))
        except (ReportError, ValueError, TypeError, ArithmeticError, KeyError, IndexError):
            continue
    return result

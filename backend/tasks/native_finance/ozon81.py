"""Period-by-period Ozon accruals. Realization can supply labels, never extra cash."""
from collections import defaultdict
from decimal import Decimal

from . import ozon, ozon66
from .model import identifier, money, norm, single_header
from .report_preview import _ozon_shop_id
from .xlsx import ReportError


def _attributes(header):
    return {field: [c for c, label in header.items() if norm(label) in names]
            for field, names in (
                ('name', {'название товара', 'наименование товара'}),
                ('barcode', {'штрих-код товара', 'штрихкод', 'штрих-код'}),
                ('pack', {'количество в упаковке', 'штук в упаковке'}))}


def _collect(info, columns, row, ref=None):
    for field, indexes in columns.items():
        for col in indexes:
            raw = row.get(col)
            if raw in (None, ''):
                continue
            value = str(raw).strip()
            if field == 'pack':
                value = int(value) if value.isascii() and value.isdigit() and 0 < len(value) <= 9 else None
                value = value or None
            elif field == 'barcode' and (not value.isascii() or not value.isdigit()):
                value = None
            info[field].add(value)
            if ref:
                info['refs'].add(ref)


def _period(sheet, hit, period, file, tab, metadata, stock):
    products = ozon66._products(sheet, hit, period, file, tab)
    start, cols = hit
    header = sheet.rows[start][1]
    attrs = _attributes(header)
    sku_col, = [i for i, v in header.items() if norm(v) == 'sku']
    final, = [i for i, v in header.items() if norm(v) in ozon._FINAL]
    units = [i for i, v in header.items() if norm(v) == 'количество']
    sold, costs = defaultdict(int), defaultdict(lambda: defaultdict(int))
    bad_qty, bad_returns = set(), set()
    shared = False
    for _, row in sheet.rows[start + 1:]:
        group, kind = norm(row.get(cols[ozon._GROUP])), norm(row.get(cols[ozon._KIND]))
        if not group or not kind:
            continue
        value = int(money(row[final]) * 100)
        if row.get(sku_col) in ('', None):
            shared |= value != 0
            continue
        sku = identifier(row[sku_col])
        _collect(metadata[period, sku], attrs, row)
        article = ozon66._article(group, kind)
        if article == 'Продажи':
            n = row.get(units[0]) if len(units) == 1 else None
            if isinstance(n, Decimal) and 0 < n <= ozon66._LIMIT and n == int(n):
                sold[sku] += int(n)
            else:
                bad_qty.add(sku)
        if article == 'Возвраты':
            costs[sku]['refunds'] -= value
            if value >= 0:
                bad_returns.add(sku)
        elif article == 'Комиссия':
            costs[sku]['commission'] -= value
        elif article == 'Хранение':
            costs[sku]['storage'] -= value
        elif article == 'Доставка':
            costs[sku]['logistics'] -= value
        elif article == 'Реклама':
            costs[sku]['ads'] -= value
        elif article in ('Прочие начисления','Корректировки'):
            costs[sku]['other'] -= value

    for p in products:
        sku = p['sku']
        info = metadata[period, sku]
        qty = sold[sku] if p['sales'] and sku not in bad_qty and sold[sku] <= ozon66._LIMIT else None
        values = dict(qty=qty, sales=p['sales'], net=None if shared else p['amount'],
                      stock=stock.get((sku, period[-10:])))
        for field in ('barcode', 'pack', 'name'):
            found = info[field]
            values[field] = next(iter(found)) if len(found) == 1 else None
        values['noReturn82'] = ('refunds' not in costs[sku] and 'other' not in costs[sku]
                                and not shared and p['qty'] is not None and not p['missing'])
        for field in ('ads', 'logistics', 'refunds','commission','storage','other'):
            amount = costs[sku].get(field)
            values[field] = amount if amount is not None and 0 <= amount <= ozon66._LIMIT else None
        if sku in bad_returns:
            values['refunds'] = None
        missing = list(p['missing'])
        for field, label in [('barcode', 'Штрихкод'), ('pack', 'Размер упаковки'), ('name', 'Название'),
                             ('ads', 'Реклама'), ('logistics', 'Логистика'), ('refunds', 'Возвраты'),
                             ('stock', 'Остаток на конец периода')]:
            if values[field] is None:
                missing.append(label)
        yield dict(sku=sku, period=period, **values, refs=p['refs'] + sorted(info['refs']), missing=missing)


def project81(view, books):
    intake = view.get('intake') or {}
    if intake.get('market') != 'ozon':
        return []
    periods = set(intake.get('periods', []))
    windows, stores = {}, set()
    metadata = defaultdict(lambda: defaultdict(set))
    stock = {}
    turnover = (view.get('signals') or {}).get('turnover') or {}
    if turnover.get('status') == 'ok':
        for balance in turnover.get('balances', []):
            key = balance['sku'], balance['date']
            n = balance['units']
            stock[key] = n if key not in stock and type(n) is int and 0 <= n <= ozon66._LIMIT else None
    try:
        for index, sheets in enumerate(books.values(), 1):
            file = view.get('positions75', {}).get(index, index)
            for tab, sheet in enumerate(sheets, 1):
                hit = single_header(sheet, ozon66._HEADER)
                operations = []
                report = None if hit else ozon.reconcile(sheet, operations=operations)
                if not hit and not report:
                    continue
                store = _ozon_shop_id(sheet)
                if not store or sheet.reviewed_shop not in (None, store):
                    return []
                stores.add(store)
                if len(stores) > 1:
                    return []
                if hit:
                    _, bounds = ozon._coverage(sheet.rows[:hit[0]], monthly=False)
                    if not bounds:
                        return []
                    period = f'{bounds[0]}/{bounds[1]}'
                    if period not in periods or period in windows:
                        return []
                    windows[period] = sheet, hit, period, file, tab
                elif report.scope and report.reported_total == report.total:
                    spans = [p for p in periods if p[:7] == report.scope == p[-10:-3]]
                    if len(spans) != 1:
                        continue
                    header, = [r for _, r in sheet.rows[:39] if {'sku', 'название товара', 'артикул'}
                               <= {norm(v) for v in r.values()}]
                    attrs = _attributes(header)
                    for line, sku, _, _, row in operations:
                        _collect(metadata[spans[0], sku], attrs, row, f'Файл {file}, лист {tab}, строка {line}')
        return [r for p in sorted(windows) for r in _period(*windows[p], metadata, stock)]
    except (ReportError, ArithmeticError, KeyError, ValueError, TypeError, IndexError):
        return []

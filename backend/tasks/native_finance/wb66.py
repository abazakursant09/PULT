"""Last admitted WB period, never allocate store totals to products."""
from collections import Counter, defaultdict

from . import item_bridge, return_basis_wb, sku_basis_wb as basis, sku_logistics_wb, wb, wb73
from .expense_audit import rub
from .xlsx import ReportError


def _period_books(books, period):
    selected, stores = {}, set()
    for raw, sheets in books.items():
        keep = []
        for sheet in sheets:
            summary = wb._header(sheet, (wb._REPORT, wb._REPORT_TYPE, wb._CONTROL))
            hit = summary or wb._header(sheet, basis._GOODS)
            if not hit:
                continue
            head = hit[0]
            columns = [c for c in basis._wb_shop_columns(sheet.rows[head][1]) if c[1] == 'shop']
            for _, row in basis._body(sheet, head):
                shop = basis._wb_shop(columns, row)
                if shop:
                    stores.add(shop[1])
            # A single summary may contain several weeks. _scope selects its
            # statements by number, dates, type and reconciled goods amount.
            if summary or basis.wb_weekly._detail_period(wb.reconcile(sheet), None) == period:
                keep.append(sheet)
        if keep:
            selected[raw] = keep
    if len(stores) != 1:
        raise ReportError('Нет однозначного магазина WB.')
    return selected, stores.pop()


def _project(view, books, period):
    selected, store = _period_books(books, period)
    summaries, details = basis._read_documents(selected, store)
    if not details or basis._scope(summaries, details) != period:
        return []
    goods = basis._rows(details)
    admitted = {r['sku'] for r in view['skuBasis']['rows']}
    if not goods or any(r['sku'] not in admitted for r in goods):
        return []
    lines = list(return_basis_wb._lines(summaries, details))
    ids = Counter(line.operation for line in lines if line.operation)
    units = defaultdict(int)
    unknown = set()
    for line in lines:
        if line.role not in ('продажа', 'возврат'):
            continue
        if line.operation and ids[line.operation] > 1:
            return []
        if line.units is None:
            unknown.add(line.sku)
        else:
            units[line.sku] += line.units if line.role == 'продажа' else -line.units

    logistics = sku_logistics_wb.build(selected, store, dict(period=period, rows=goods))
    delivery = {r['sku']: r for r in logistics['rows'] if r.get('refs') and
                r.get('status') in ('crossed', 'deeper', 'reduced', 'no-drop')}
    fees, shared, gaps = item_bridge.wb_rows(selected, store)
    gaps.update(name for name, value in shared.items() if value)
    if logistics.get('unmatched'):
        gaps.add('Связь всех начислений логистики с SKU')
    result = []
    for row in goods:
        sku = row['sku']
        missing = sorted(gaps)
        refs = list(row['refs'])
        amount = item_bridge.cents(row['realization'])
        parts = row.get('realizationParts')
        qty = units.get(sku) if parts and sku not in unknown else None
        if qty is None:
            missing.append('Чистое количество продаж за вычетом возвратов')
        detail = [f'К перечислению после комиссии WB и возвратов: {rub(amount)}']
        if parts:
            detail.append('в том числе уже вычтены возвраты: ' + parts['returns'])
        charge = delivery.get(sku)
        if charge:
            amount -= item_bridge.cents(charge['drag'])
            detail.append('логистика: ' + charge['drag'])
            refs.extend(charge['refs'])
        else:
            missing.append('Сверенная логистика по SKU, Srid и RRD ID')
        for name, value in sorted(fees[sku].items()):
            amount -= value
            detail.append(f'{name}: {rub(value)}')
        # realizationParts.sales is already net of commission, and the
        # summary's Продажа has no SKU dimension.
        detail.append(f'после известных расходов до себестоимости: {rub(amount)}.')
        result.append(dict(sku=sku, period=period, amount=amount, qty=qty, sales=None,
                           complete=False, detail='; '.join(detail), missing=missing,
                           refs=list(dict.fromkeys(refs))))
    wb73.complete(selected, details, lines, result)
    for row in result:
        if row['complete']:
            row['detail'] += f" Продажи до комиссии: {rub(row['sales'])}. Итог сверен со сводкой WB."
        else:
            row['missing'].append('Валовые продажи до комиссии по SKU')
            row['detail'] += ' Несвязанные расходы не распределены.'
    return result


def project(view, books):
    intake = view.get('intake') or {}
    periods = intake.get('periods')
    if intake.get('market') != 'wildberries' or not periods or not books:
        return []
    try:
        return _project(view, books, max(periods))
    except (ReportError, ArithmeticError, ValueError, TypeError, KeyError, IndexError):
        return []

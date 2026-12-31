"""SKU balances from admitted Market forms, never from the shipment count."""
from collections import defaultdict

from . import item_bridge, sku_basis_ym, yandex
from .expense_audit import rub
from .xlsx import ReportError
from .ym73 import extend


def project(view, books):
    intake = view.get('intake') or {}
    basis = view.get('skuBasis') or {}
    month = basis.get('period')
    if (not month or not books or intake.get('market', 'yandex') != 'yandex'
            or not basis.get('rows') or any(p[:7] > month for p in intake.get('periods', []))):
        return []
    try:
        reports = [(yandex.parse_workbook(s), s) for s in books.values()]
        stores = {r.external_store_id for r, _ in reports}
        if len(stores) != 1 or max((r.scope or '' for r, _ in reports), default='') > month:
            return []
        store = stores.pop()
        verified = sku_basis_ym.build(books, store)
        if verified['period'] != month or verified['rows'] != basis['rows']:
            return []
        # Recheck the supplied workbooks, not just the cached amounts in the preview.
        audit = item_bridge.project('yandex', store, books, view)
        if 'itemAudit' in view and view['itemAudit'] != audit:
            return []
        refs = defaultdict(list)
        for report, sheets in reports:
            if report.format == 'ym_netting' and report.scope == month:
                for _, _, _, key, src, _, _, tab, line in sku_basis_ym._transactions(sheets):
                    if 'компенсаци' in src:
                        refs[key[1]].append(f'«О платежах» {month}, лист {tab}, строка {line}')
        logistics = view.get('skuLogistics') or {}
        if logistics.get('period') == month:
            for row in logistics.get('rows', []):
                refs[row['sku']].extend(row.get('refs') or [])
        rows = _rows(verified, audit, refs)
        extend(rows, reports, audit, month)
        return rows
    except (ReportError, ArithmeticError, ValueError, KeyError, TypeError, IndexError):
        return []


def _rows(basis, audit, refs):
    month = basis['period']
    owner = audit.get('owner') or {}
    items = {r['sku']: r for r in audit['items']}
    result = []
    for row in basis['rows']:
        sku = row['sku']
        item = items.get(sku)
        amount = None
        missing = list(owner.get('gaps', []))
        detail = 'Платежи за вычетом возвратов: ' + row['realization'] + '.'
        if item and item['period'] == month:
            fees = item['fees']
            compensation = -fees.get('Компенсации со сторно', 0)
            services = item['delivery'] + sum(fees.values()) + compensation
            amount = item['amount'] + compensation - services
            detail += (f' Компенсации за вычетом сторно: {rub(compensation)};'
                       f' услуги с доставкой: {rub(services)}. Остаток до себестоимости: {rub(amount)}.')
        if not item or item['limited'] or not owner.get('covered'):
            missing.append('Полная привязка услуг и платежей к SKU')
            detail += ' Не все операции связаны с товаром.'
        # Monthly buyer payments and units dispatched are not gross sales or net units.
        missing.extend(['Валовые продажи: платёж не равен цене продажи', sku_basis_ym._UNITS])
        links = [r for r in [*row['refs'], *refs[sku]] if isinstance(r, str) and r.strip()]
        result.append(dict(sku=sku, period=month, amount=amount, qty=None, sales=None,
                           complete=False, detail=detail, missing=missing, refs=sorted(set(links))))
    return result

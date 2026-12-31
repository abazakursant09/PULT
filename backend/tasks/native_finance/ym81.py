"""ЯМ: итог сверенных начислений за месяц, без оценки выкупа по отгрузке."""
from collections import defaultdict

from . import item_bridge, sku_basis_ym as pay, sku_logistics_ym, yandex as ym, ym66
from .model import identifier, single_header
from .xlsx import ReportError


def _evidence(reports):
    refs = defaultdict(set)
    attrs = defaultdict(lambda: defaultdict(set))
    for pos, report, sheets in reports:
        if len(report.periods) != 1:
            continue
        period = report.periods[0]
        if report.format == 'ym_netting':
            for _, valid, _, key, _, _, _, tab, n in pay._transactions(sheets):
                if valid and key[1]:
                    refs[period, key[1]].add((pos, tab, n))
            continue
        orders = report.format == 'ym_orders'
        if not orders and report.format != 'ym_services':
            continue
        required = (ym._STORE, ym._ORDER, ym._SKU, ym._PRICE, ym._UNITS) if orders else (ym._STORE, ym._ACT)
        for tab, sheet in enumerate(sheets, 1):
            hit = single_header(sheet, required)
            if not hit:
                continue
            start, _ = hit
            head = sheet.rows[start][1]
            sku_col = ym._column(head, ym._SKU)
            fields = {'barcode': ('Штрихкод', 'Штрихкод товара'),
                      'name': ('Название товара', 'Наименование товара'),
                      'pack': ('Количество в упаковке', 'Количество штук в упаковке')}
            cols = {k: ym._column(head, *names) for k, names in fields.items()} if orders else {}
            for n, row in sheet.rows[start + 1:]:
                if row.get(sku_col) in ym._BLANK:
                    continue
                sku = identifier(row[sku_col])
                refs[period, sku].add((pos, tab, n))
                for field, col in cols.items():
                    value = row.get(col)
                    if value in ym._BLANK:
                        continue
                    text = str(value).strip()
                    if field == 'pack':
                        text = int(text) if text.isascii() and text.isdigit() and 0 < int(text) <= 2**53-1 else None
                    attrs[period, sku][field].add(text)
    return refs, attrs


def project81(view, books):
    intake = view.get('intake') or {}
    if not books or intake.get('market') != 'yandex':
        return []
    try:
        positions = view.get('positions75') or {}
        reports = [(positions.get(i, i), ym.parse_workbook(s), s)
                   for i, s in enumerate(books.values(), 1)]
        stores = {r.external_store_id for _, r, _ in reports}
        if len(stores) != 1 or not all(stores):
            return []
        store = stores.pop()
        refs, attrs = _evidence(reports)
        result = []
        for period in sorted(set(intake['periods'])):
            month = period[:7]
            basis = pay.build(books, store, selected_period=month)
            if not basis['rows']:
                continue
            logistics = sku_logistics_ym.build(books, store, basis)
            try:
                audit = item_bridge.project('yandex', store, books, dict(skuBasis=basis, skuLogistics=logistics))
            except (ReportError, ValueError, ArithmeticError):
                audit = {'items': []}
            owner = audit.get('owner') or {}
            items = {r['sku']: r for r in audit['items']}
            balances = {r['sku']: r['amount'] for r in ym66._rows(basis, audit, defaultdict(list))}
            for row in basis['rows']:
                sku = row['sku']
                key = period, sku
                if not refs[key]:
                    continue
                item = items.get(sku)
                complete = (item and not item['limited'] and owner.get('covered')
                            and not owner.get('gaps') and owner.get('shared') == '0')
                metadata = {field: next(iter(values)) if len(values) == 1 else None
                            for field, values in attrs[key].items()}
                missing = ['Выкупленные штуки: сверьте количество выкупленных единиц по заказу и SKU '
                           'за период. «Передано в доставку» не подтверждает выкуп.',
                           'Валовые продажи: нужна сумма выкупленных товаров до удержаний по SKU '
                           'за период выкупа. Платёж по дате транзакции её не подтверждает.',
                           'Остаток на конец периода']
                if not complete:
                    missing.append('Не сверены все платежи и услуги по SKU')
                for field, label in [('barcode', 'Штрихкод'), ('name', 'Название товара'), ('pack', 'Упаковка')]:
                    if not metadata.get(field):
                        missing.append(label)
                result.append(dict(sku=sku, period=period, barcode=metadata.get('barcode'),
                                   pack=metadata.get('pack'), name=metadata.get('name'),
                                   qty=None, sales=None, stock=None,
                                   net=balances[sku] if complete else None,
                                   ads=item['fees'].get('Продвижение', 0) if complete else None,
                                   logistics=item['delivery'] if item and item['delivery'] >= 0 else None,
                                   refunds=item_bridge.cents(row['realizationParts']['returns']),
                                   refs=[f'Файл {p}, лист {tab}, строка {n}' for p, tab, n in sorted(refs[key])],
                                   missing=missing))
        return result
    except (ReportError, ArithmeticError, ValueError, KeyError, IndexError, TypeError):
        return []

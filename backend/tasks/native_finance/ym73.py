"""Strict synthetic extension to the orders sheet, not a claim about standard exports."""
import re
from collections import defaultdict

from . import sku_basis_ym as pay, yandex as ym
from .expense_audit import rub
from .item_bridge import cents
from .model import money, single_header
from .xlsx import ReportError


def _proof(reports, month):
    orders = [(r, s) for r, s in reports if r.format == 'ym_orders'
              and len(r.periods) == 1 and r.periods[0][:7] == month]
    ledgers = [s for r, s in reports if r.format == 'ym_netting' and r.scope == month]
    if len(orders) != 1 or len(ledgers) != 1 or orders[0][0].incomplete_payment_links:
        return {}
    paid, adjustments = {}, defaultdict(int)
    for _, valid, _, key, source, kind, value, _, _ in pay._transactions(ledgers[0]):
        if not valid or None in key or value <= 0:
            return {}
        if source == pay._BUYER and kind == 'начисление' and key not in paid:
            paid[key] = cents(value)
        elif source == 'компенсация за скидку' and kind == 'начисление':
            adjustments[key] += cents(value)
        elif source == 'возврат компенсации за скидку' and kind == 'удержание':
            adjustments[key] -= cents(value)
        else:
            return {}
    if adjustments.keys() - paid.keys() or any(v < 0 for v in adjustments.values()):
        return {}

    goods = {}
    for tab, sheet in enumerate(orders[0][1], 1):
        hit = single_header(sheet, (ym._STORE, ym._ORDER, ym._SKU, ym._PRICE, ym._UNITS))
        if hit is None:
            continue
        start, cols = hit
        header = sheet.rows[start][1]
        sold = ym._column(header, 'Выкуплено, шт.')
        returned = ym._column(header, 'Возвращено, шт.')
        if sold is None or returned is None:
            return {}
        bank, day, buyer, _ = ym._buyer_columns(header, ym._upper(sheet, start))
        for line, row in sheet.rows[start + 1:]:
            if all(v in ym._BLANK for v in row.values()):
                continue
            key = ym._payment_key(sheet, row.get(cols[ym._ORDER]), row.get(cols[ym._SKU]),
                                  row.get(bank), row.get(day))
            units = str(row.get(sold))
            if (key not in paid or not re.fullmatch(r'[1-9][0-9]{0,8}', units)
                    or str(row.get(returned)) != '0' or units != str(row.get(cols[ym._UNITS]))):
                return {}
            payment = paid.pop(key)
            gross = cents(money(row[cols[ym._PRICE]])) * int(units)
            if payment != cents(money(row[buyer])) or gross != payment + adjustments[key]:
                return {}
            sku = key[1]
            qty, sales, receipts, refs = goods.get(sku, (0, 0, 0, []))
            refs.append(f'«По заказам» {month}, лист {tab}, строка {line}')
            goods[sku] = qty + int(units), sales + gross, receipts + payment, refs
    return {} if paid else goods


def extend(rows, reports, audit, month):
    owner = audit.get('owner') or {}
    if (not owner.get('covered') or owner.get('period') != month or owner.get('gaps')
            or owner.get('shared') != '0'):
        return
    try:
        proof = _proof(reports, month)
    except (ReportError, ArithmeticError, ValueError, KeyError, TypeError, IndexError):
        return
    items = {i['sku']: i for i in audit['items']}
    if not proof or proof.keys() != items.keys() or proof.keys() != {r['sku'] for r in rows}:
        return
    for row in rows:
        item = items[row['sku']]
        qty, sales, paid, refs = proof[row['sku']]
        if (item['limited'] or item['period'] != month or paid != item['amount']
                or sales != paid - item['fees'].get('Компенсации со сторно', 0)
                or max(qty, sales, abs(row['amount'])) > 2**53 - 1):
            continue
        row.update(complete=True, qty=qty, sales=sales, missing=[],
                   refs=sorted(set(row['refs'] + refs)),
                   detail=f'Выкуплено {qty} шт. на {rub(sales)}, возвратов нет. ' + row['detail'])

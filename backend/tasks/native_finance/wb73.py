"""Additional proof for a closed, sales-only WB settlement."""
from collections import defaultdict

from . import sku_basis_wb as basis, wb, wb_weekly
from .item_bridge import cents
from .model import identifier, money, norm
from .xlsx import ReportError


def proof(books, details, lines):
    statements = {s['statement']: s for sheets in books.values() for sheet in sheets
                  for s in wb_weekly.statement_lines(sheet) or ()}
    sales, refs = defaultdict(int), defaultdict(list)
    settlement = 0
    operations = set()
    for line in lines:
        if (line.role not in ('продажа', 'fee') or not line.identity or
                not line.operation or line.operation in operations):
            return None
        operations.add(line.operation)
        refs[line.sku].append(line.ref)
    for doc, (_, sheet, head, cols, body) in details.items():
        header = sheet.rows[head][1]
        gross = basis._column(header, norm('Вайлдберриз реализовал Товар (Пр)'))
        if not gross:
            return None
        extra = wb._OTHER_COSTS - {'хранение', 'услуга по обработке товара'}
        outside = [c for c, label in header.items() if norm(label) in extra]
        total = 0
        for _, row in body:
            if any(cents(row[c]) for c in outside if row.get(c) not in ('', None)):
                return None
            if norm(row.get(cols[wb._REASON])) != 'продажа':
                if row.get(gross) not in ('', None) and cents(row[gross]):
                    return None
                continue
            value = cents(money(row.get(gross)))
            if value <= 0 or value < cents(row[cols[wb._GOODS]]):
                return None
            sales[identifier(row[cols[wb._SKU]])] += value
            total += value
        if total != cents(statements[doc]['sales']):
            return None
        settlement += cents(statements[doc]['settlement'])
    return sales, settlement, refs


def complete(books, details, lines, rows):
    if not rows or any(r['missing'] or not r['qty'] or r['qty'] < 0 for r in rows):
        return
    try:
        checked = proof(books, details, lines)
    except (ReportError, ValueError, ArithmeticError, KeyError, TypeError):
        return
    if not checked:
        return
    sales, settlement, refs = checked
    if set(sales) != {r['sku'] for r in rows} or sum(r['amount'] for r in rows) != settlement:
        return
    for row in rows:
        sku = row['sku']
        row.update(complete=True, sales=sales[sku],
                   refs=list(dict.fromkeys(row['refs'] + refs[sku])))

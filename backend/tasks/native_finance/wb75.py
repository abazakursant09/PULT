"""WB seller debits, not customer repayments. Only admitted finance books."""
from collections import Counter, defaultdict

from . import return_basis_wb as returns, sku_basis_wb as basis, wb66
from .xlsx import ReportError


def _rows(view, books, periods):
    _, store = wb66._period_books(books, max(periods))
    summaries, details = basis._read_documents(books, store)
    if not details:
        return []
    scope = basis._scope(summaries, details)
    lines = list(returns._lines(summaries, details))
    controls = returns._fee_controls(books, details)
    linked = {}
    returns._project(lines, store, scope[:10], None, controls, linked_returns=linked)
    ids = Counter(l.operation for l in lines if l.operation)
    counts = Counter(l.identity for l in lines if l.role == 'возврат')
    logistics, evidence = defaultdict(list), defaultdict(list)
    for line in lines:
        if line.delivery_kind and line.delivery_kind != 'forward':
            logistics[line.identity].append(line)
    for row in view.get('returns219') or []:
        evidence[row.get('id')].append(row)

    result = []
    for line in lines:
        if (line.role != 'возврат' or not line.sku or not line.operation or
                ids[line.operation] != 1 or line.span not in periods):
            continue
        refs = [line.ref]
        sale = linked.get(line.ref)
        if sale:
            refs.append(sale.ref)
        # _lines signs the seller's debit negatively. Expose its magnitude.
        refund = int(-line.amount * 100) if line.amount is not None and line.amount < 0 else None
        reason = line.return_reason.title if line.return_reason else None
        compensation = reverse = None
        unique = line.identity and counts[line.identity] == 1
        charges = logistics[line.identity]
        if (unique and sale and charges and all(
                fee.delivery_kind == 'reverse' and fee.doc in controls['logistics']
                and fee.operation and ids[fee.operation] == 1 and fee.span >= line.span
                and fee.delivery_amount is not None and fee.delivery_amount > 0
                for fee in charges)):
            reverse = sum(int(fee.delivery_amount * 100) for fee in charges)
            refs.extend(fee.ref for fee in charges)

        matches = evidence[line.operation]
        if unique and len(matches) == 1:
            row = matches[0]
            auto = row.get('auto220') or {}
            if (row.get('sku') == line.sku and row.get('order') == line.srid
                    and auto.get('status') in ('review', 'closed')):
                cause = auto.get('cause')
                if isinstance(cause, str) and cause.strip():
                    reason = cause if not reason or cause == reason else None
                # match220.paid already subtracts the reversals. Never add it twice.
                paid = auto.get('paid')
                if type(paid) is int and paid >= 0 and auto.get('refs'):
                    compensation = paid
                refs.extend(auto.get('refs') or [])
        missing = [label for value, label in (
            (reason, 'Причина возврата'), (refund, 'Удержание за товар'),
            (reverse, 'Обратная доставка по Srid и SKU'),
            (compensation, 'Компенсация с учётом сторно')) if value is None]
        if not sale:
            missing.append('Связь с исходной продажей')
        result.append(dict(sku=line.sku, period=line.span, key='wb:' + line.operation,
                           reason=reason, refund=refund, reverse=reverse, compensation=compensation,
                           refs=list(dict.fromkeys(refs)), missing=missing))
    return result


def project75(view, books):
    intake = view.get('intake') or {}
    if intake.get('market') != 'wildberries' or not intake.get('periods') or not books:
        return []
    try:
        return _rows(view, books, set(intake['periods']))
    except (ReportError, ValueError, ArithmeticError, TypeError, KeyError, IndexError):
        return []

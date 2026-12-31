"""ЯМ: только подтверждённые возвраты платежей, не количество возвращённых вещей."""
from collections import defaultdict
from hashlib import sha256

from . import explain_ym, sku_basis_ym as pay, sku_logistics_ym, yandex as ym
from .xlsx import ReportError


def _cents(value):
    scaled = value * 100
    if scaled != scaled.to_integral_value() or not 0 <= scaled <= 2**53 - 1:
        raise ValueError('Неверная сумма')
    return int(scaled)


def project75(view, books):
    intake = view.get('intake') or {}
    if not books or intake.get('market') != 'yandex':
        return []
    try:
        periods = {p[:7]: p for p in intake['periods'] if len(p) == 21 and p[10] == '/'}
        reports = [(ym.parse_workbook(s), s) for s in books.values()]
        stores = {r.external_store_id for r, _ in reports}
        if len(stores) != 1 or not all(stores):
            return []
        store = stores.pop()
        orders = explain_ym._buyer_refs([r for r, _ in reports if r.format == 'ym_orders'])
        credits, refunds = defaultdict(list), defaultdict(list)
        seen, months = set(), set()
        for report, sheets in reports:
            if report.format != 'ym_netting':
                continue
            month = report.scope
            if month not in periods or month in months or report.reported_total != report.total:
                return []
            months.add(month)
            proof = explain_ym._buyer_refs([report])
            for tx, valid, day, key, src, kind, amount, tab, n in pay._transactions(sheets):
                if tx in seen:
                    return []
                seen.add(tx)
                if not amount or src not in (pay._BUYER, pay._RETURN):
                    continue
                if not valid or None in key:
                    continue
                ref = f'ЯМ «О платежах» {month}, лист {tab}, строка {n}'
                if src == pay._BUYER and kind == 'начисление' and proof.get(key) == orders.get(key) == [amount]:
                    credits[key].append((day, amount, ref))
                elif src == pay._RETURN and kind in ('возврат', 'удержание'):
                    refunds[key].append((month, day, abs(amount), tx, ref))

        evidence = defaultdict(list)
        for row in view.get('returns219', []):
            evidence[row.get('order'), row.get('sku'), row.get('id')].append(row)
        facts, fees = {}, defaultdict(list)
        for window in sku_logistics_ym.return_windows(books, store):
            for event in window.events:
                facts[event.period, event.identity] = event
            for fee in window.expenses:
                fees[fee.event.period, fee.event.identity].append(fee)
        result = []
        for key, events in refunds.items():
            if len(credits[key]) != 1 or len(events) != 1:
                continue  # Несколько списаний одного платежа не доказывают число возвратов.
            paid_day, paid, credit_ref = credits[key][0]
            month, day, amount, tx, ref = events[0]
            if day < paid_day or amount > paid:
                continue
            order, sku = key[:2]
            refund = _cents(amount)
            refs = ['ЯМ «По заказам»: совпали SKU, заказ, поручение, дата и сумма', credit_ref, ref]
            reason = reverse = None
            linked = evidence[order, sku, tx]
            if len(linked) == 1:
                row = linked[0]
                auto = row.get('auto220') or {}
                cause = auto.get('cause')
                if (row.get('amount') == refund and row.get('status') != 'hold'
                        and auto.get('status') != 'hold' and isinstance(cause, str) and cause.strip()):
                    reason = cause.strip()
                    refs.extend(x for x in auto.get('refs', []) if isinstance(x, str) and x.strip())
            identity = month, key[:2]
            fact = facts.get(identity)
            if fact and fact.ref == ref and fact.refund == amount:
                if fact.reason and fact.reason.title:
                    reason = fact.reason.title if reason in (None, fact.reason.title) else None
                    refs.append(fact.reason.ref)
                charges = fees[identity]
                if charges and sum(f.amount for f in charges) >= 0:
                    reverse = _cents(sum(f.amount for f in charges))
                    refs.extend(sorted(f.ref for f in charges))
            missing = ['Нет подтверждённой компенсации продавцу со сторно по этому возврату']
            if reason is None:
                missing.append('Нет подтверждённой причины возврата')
            if reverse is None:
                missing.append('Нет однозначной привязки обратной логистики')
            token = sha256(f'ym:{store}:{tx}'.encode()).hexdigest()
            result.append(dict(sku=sku, period=periods[month], key=token, reason=reason,
                               refund=refund, reverse=reverse, compensation=None, refs=refs, missing=missing))
        return sorted(result, key=lambda r: (r['period'], r['sku'], r['key']))
    except (ReportError, ArithmeticError, ValueError, TypeError, KeyError, IndexError):
        return []

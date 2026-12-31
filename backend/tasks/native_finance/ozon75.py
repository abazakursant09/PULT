"""Ozon: link only unambiguous posting/SKU pairs across admitted accrual windows."""
from collections import defaultdict
from hashlib import sha256
import json

from . import ozon
from .cause222 import clean_cause
from .sku_basis_ozon import _count
from .model import money, norm, single_header
from .ozon66 import _HEADER, _RETURNS, _SALES
from .ozon_sku_charges import _column, _posting_key
from .report_preview import _ozon_shop_id
from .sku_charges import key
from .sku_logistics_ozon import _REVERSE, _STORNO


def _role(group, kind):
    if group == 'продажи' and kind in _SALES:
        return 'sale'
    if group == 'возвраты' and kind in _RETURNS:
        return 'refund'
    if group == 'услуги доставки' and _STORNO.get(kind, kind) in _REVERSE:
        return 'reverse' if kind in _REVERSE else 'reverse_cancel'
    return {'компенсация': 'credit', 'сторно компенсации': 'credit_cancel'}.get(kind)


def _balance(events, role, sign, day, refs):
    lines, cancels = events[role], events[role + '_cancel']
    if len(lines) != 1 or len(cancels) > 1:
        return None
    booked, amount, ref = lines[0]
    if booked < day or sign * amount <= 0:
        return None
    if cancels:
        when, correction, source = cancels[0]
        if when < booked or sign * correction >= 0 or abs(correction) > abs(amount):
            return None
        amount += correction
        refs.append(source)
    refs.append(ref)
    return sign * amount


def _reason(matches, refund, refs):
    if len(matches) != 1:
        return None
    row = matches[0]
    proof = row.get('auto220') or {}
    if (not proof.get('status') or proof['status'] == 'hold' or row.get('status') == 'hold'
            or row.get('historyHold') or row.get('amount') not in (None, refund)):
        return None
    cause = clean_cause(proof.get('cause'))
    if cause:
        refs.extend(r for r in [row.get('ref'), *proof.get('refs', [])] if isinstance(r, str) and r)
    return cause


def project75(view, books):
    intake = view.get('intake') or {}
    periods = intake.get('periods') or []
    if intake.get('market') != 'ozon' or not periods:
        return []
    groups = defaultdict(lambda: defaultdict(list))
    windows, stores = set(), set()
    for file, sheets in enumerate(books.values(), 1):
        for tab, sheet in enumerate(sheets, 1):
            hit = single_header(sheet, _HEADER)
            if not hit:
                continue
            start, cols = hit
            report = ozon.reconcile_accruals(sheet)
            store = _ozon_shop_id(sheet)
            _, bounds = ozon._coverage(sheet.rows[:start], monthly=False)
            if (not store or sheet.reviewed_shop not in (None, store) or not bounds or
                    not report or report.reported_total not in (None, report.total)):
                return []
            stores.add(store)
            period = f'{bounds[0]}/{bounds[1]}'
            if period not in periods or period in windows or len(stores) != 1:
                return []
            windows.add(period)
            header = sheet.rows[start][1]
            sku_col = _column(header, 'sku', 'sku ozon')
            qty = _column(header, 'количество')
            posting = _column(header, 'номер отправления', 'отправление')
            typed = _column(header, 'тип идентификатора начисления', 'тип id начисления')
            final = _column(header, *ozon._FINAL)
            for line, row in sheet.rows[start + 1:]:
                role = _role(norm(row.get(cols[ozon._GROUP])), norm(row.get(cols[ozon._KIND])))
                if not role:
                    continue
                order, _ = _posting_key(row, posting, typed, cols[ozon._ID])
                sku = key(row.get(sku_col))
                if not order or not sku:
                    continue
                day = ozon._booking_day(sheet.source_date(row.get(cols[ozon._BOOKED])))
                if not day or not bounds[0] <= day <= bounds[1]:
                    return []
                amount = int(money(row[final]) * 100)
                source = view.get('positions75', {}).get(file, file)
                ref = f'Файл {source}, лист {tab}, строка {line}'
                events = groups[order, sku]
                events[role].append((day, amount, ref))
                if role == 'refund':
                    events['qty'].append(_count(row.get(qty)))
                    events['period'].append(period)

    causes = defaultdict(list)
    tracking = defaultdict(list)
    for event in view.get('tracking75', []):
        tracking[event['order'], event['sku']].append(event)
    for row in view.get('returns219') or []:
        causes[row.get('order'), row.get('sku')].append(row)
    result = []
    for identity, events in groups.items():
        # A posting is not a return ID. Never spread one fee over several returns.
        if len(events['refund']) != 1 or len(events['sale']) != 1:
            continue
        sold, gross, sale_ref = events['sale'][0]
        day, debit, ref = events['refund'][0]
        if sold > day or not 0 < -debit <= gross:
            continue
        refs = [sale_ref, ref]
        reverse = _balance(events, 'reverse', -1, day, refs)
        compensation = _balance(events, 'credit', 1, day, refs)
        reason = _reason(causes[identity], -debit, refs)
        if not causes[identity] and len(tracking[identity]) == 1:
            event = tracking[identity][0]
            if (event.get('customer') and events['qty'] == [event['value']]
                    and str(sold) <= event['started'] <= str(day)):
                reason = clean_cause(event.get('cause'))
                if reason:
                    refs.append(event['ref'])
        missing = [name for name, value in (('Причина возврата', reason),
                   ('Обратная доставка', reverse), ('Компенсация с учётом сторно', compensation))
                   if value is None]
        period = events['period'][0]
        token = json.dumps(['ozon', store, *identity, period], ensure_ascii=False).encode()
        result.append(dict(sku=identity[1], period=period, key=sha256(token).hexdigest(),
                           reason=reason, refund=-debit, reverse=reverse, compensation=compensation,
                           refs=sorted(set(refs)), missing=missing))
    return sorted(result, key=lambda r: (r['period'], r['sku'], r['key']))

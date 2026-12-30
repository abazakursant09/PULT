"""Offline teaching ledger only. This is not a native Market report."""
import re
from collections import defaultdict
from datetime import date
from decimal import Decimal

from .xlsx import read_xlsx


_MARK = 'Учебная сверка ym74'
_HEADER = ('ID магазинов', 'Ваш SKU', 'Период продаж', 'Номер заказа', 'ID транзакции',
           'Тип транзакции', 'ID исходной операции', 'Количество, шт.', 'Сумма транзакции',
           'Расходы до возвратов', 'Себестоимость за шт.', 'Возвращено, шт.')
_PARENT = {'Возврат': 'Продажа', 'Обратная логистика': 'Возврат',
           'Возврат в оборот': 'Возврат', 'Списание': 'Возврат',
           'Компенсация': 'Возврат', 'Сторно компенсации': 'Компенсация'}


def _number(value, money=False):
    text = str(value)
    if not re.fullmatch(r'[0-9]{1,12}(?:[.,][0-9]{1,2})?' if money else r'[0-9]{1,9}', text):
        raise ValueError
    return int(Decimal(text.replace(',', '.')) * 100) if money else int(text)


def _calculate(ops):
    children = defaultdict(list)
    sales = []
    for key, (order, kind, parent, qty, amount, fees, cost, back) in ops.items():
        if kind == 'Продажа':
            if parent is not None:
                raise ValueError
            sales.append(key)
            continue
        if (parent not in ops or ops[parent][:2] != (order, _PARENT[kind])
                or any(x is not None for x in (fees, cost, back))):
            raise ValueError
        if kind in ('Возврат', 'Возврат в оборот', 'Списание'):
            if not _number(qty):
                raise ValueError
        elif qty is not None:
            raise ValueError
        if kind in ('Возврат в оборот', 'Списание'):
            if amount is not None:
                raise ValueError
        elif not _number(amount, True) and kind not in ('Обратная логистика', 'Компенсация'):
            raise ValueError
        children[parent, kind].append(key)
    if not sales:
        raise ValueError

    def count(key, kind):
        return sum(_number(ops[k][3]) for k in children[key, kind])

    def cents(key):
        return _number(ops[key][4], True)

    sold = returned = before = refund = reverse = restored = compensation = 0
    missing = {}
    for sale in sales:
        _, _, _, units, _, fees, cost, back = ops[sale]
        n, expected = _number(units), _number(back)
        if not n or not cents(sale) or expected > n or count(sale, 'Возврат') != expected:
            raise ValueError
        unit = _number(cost, True)
        sold += n
        returned += expected
        before += cents(sale) - _number(fees, True) - n * unit
        refunds = children[sale, 'Возврат']
        debit = sum(map(cents, refunds))
        if debit > cents(sale):
            raise ValueError
        refund += debit
        for event in refunds:
            qty = _number(ops[event][3])
            ready = count(event, 'Возврат в оборот')
            accounted = ready + count(event, 'Списание')
            if accounted > qty:
                raise ValueError
            if accounted < qty:
                missing['restored'] = 'Не подтверждена судьба всех возвращённых единиц.'
            restored += ready * unit
            routes = children[event, 'Обратная логистика']
            if not routes:
                missing['reverse'] = 'Нет суммы обратной доставки.'
            reverse += sum(map(cents, routes))
            credits = children[event, 'Компенсация']
            if not credits:
                missing['compensation'] = 'Не подтверждена компенсация или её отсутствие.'
            for credit in credits:
                balance = cents(credit) - sum(map(cents, children[credit, 'Сторно компенсации']))
                if balance < 0:
                    raise ValueError
                compensation += balance
    amounts = dict(sold=sold, returned=returned, before=before, refund=refund, reverse=reverse,
                   restored=restored, compensation=compensation)
    if any(abs(v) > 2**53 - 1 for v in amounts.values()):
        raise ValueError
    return {**amounts, **dict.fromkeys(missing), 'missing': list(missing.values())}


def project74(files: list[bytes]) -> list[dict]:
    groups, identities, conflicts = {}, {}, set()
    try:
        for index, raw in enumerate(files, 1):
            sheets = read_xlsx(raw)
            if not sheets or not sheets[0].rows or sheets[0].rows[0] != (1, {1: _MARK}):
                continue
            rows = sheets[0].rows
            if len(sheets) != 1 or len(rows) < 3 or rows[1] != (2, dict(enumerate(_HEADER, 1))):
                return []
            for line, row in rows[2:]:
                if not row:
                    continue
                if any(c > len(_HEADER) for c in row):
                    return []
                store, sku, period, order, key, kind, parent, *values = (
                    row.get(c) for c in range(1, len(_HEADER) + 1))
                if not all(isinstance(v, str) and v.strip() == v and v for v in
                           (store, sku, period, order, key, kind)):
                    return []
                start, end = period.split('/')
                if (not re.fullmatch(r'[1-9][0-9]{0,14}', store) or len(start) != 10 or len(end) != 10
                        or date.fromisoformat(start) > date.fromisoformat(end)):
                    return []
                scope = store, sku, period
                ops, refs = groups.setdefault(scope, ({}, []))
                entry = order, kind, parent, *values
                original = identities.setdefault(key, scope)
                if original != scope or (key in ops and ops[key] != entry):
                    conflicts.update((scope, original))
                elif key in ops:
                    continue
                else:
                    ops[key] = entry
                refs.append(f'Файл {index}, лист 1, строка {line}')
    except (ValueError, TypeError, ArithmeticError):
        return []
    if len({(store, period) for store, _, period in groups}) > 1:
        return []
    result = []
    for scope, (ops, refs) in sorted(groups.items()):
        store, sku, period = scope
        try:
            if scope in conflicts:
                raise ValueError
            values = _calculate(ops)
        except (KeyError, ValueError, TypeError, ArithmeticError):
            values = dict(sold=None, returned=None, before=None, refund=None, reverse=None,
                          restored=None, compensation=None,
                          missing=['Конфликт или неполная связь операций учебной сверки.'])
        result.append(dict(store=store, sku=sku, period=period, refs=refs, **values))
    return result

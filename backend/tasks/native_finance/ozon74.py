"""Только учебная сверка. Не адаптер штатной выгрузки Ozon."""
from collections import defaultdict
from datetime import date
from decimal import Decimal

from .xlsx import ReportError, read_xlsx


_MARK = 'Учебная сверка ozon74'
_HEAD = ('ID начисления', 'Дата начисления', 'SKU', 'Тип начисления',
         'Исходная операция', 'Количество', 'Сумма, коп.', 'Цена закупки, коп.')
_PARENT = {'Возврат': 'Продажа', 'Обратная доставка': 'Возврат',
           'В оборот': 'Возврат', 'Компенсация': 'Возврат', 'Сторно': 'Компенсация'}
_FIELDS = ('sold', 'returned', 'before', 'refund', 'reverse', 'restored', 'compensation')


def _day(value):
    if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
        raise ValueError('Неверная дата операции')
    return value


def _number(value, minimum=0):
    if (not isinstance(value, Decimal) or not value.is_finite() or
            not minimum <= value <= 2**53 - 1 or value != value.to_integral_value()):
        raise ValueError('Нужно целое количество или сумма в копейках')
    return int(value)


def _calculate(events):
    # Суммы неотрицательны. Продажа содержит начисление за всю строку после
    # расходов, цена закупки — за штуку. Отдельная новая цена не меняет продажу.
    totals = dict.fromkeys(_FIELDS, 0)
    children = defaultdict(list)
    sales, returns, payments = {}, {}, {}
    for ident, (day, kind, parent, qty, amount, cost) in events.items():
        _day(day)
        if kind in _PARENT:
            source = events.get(parent)
            if not source or source[1] != _PARENT[kind] or day < source[0]:
                raise ValueError(f'{ident}: нет связи с операцией «{_PARENT[kind]}»')
            children[parent].append(ident)
        elif kind not in ('Продажа', 'Новая цена') or parent is not None:
            raise ValueError('Неизвестная операция или лишняя связь')
        if kind not in ('Продажа', 'Новая цена') and cost is not None:
            raise ValueError('Цена допустима только в продаже или записи новой цены')
        if kind not in ('Продажа', 'Возврат', 'В оборот') and qty is not None:
            raise ValueError('Лишнее количество')
        if kind in ('В оборот', 'Новая цена') and amount is not None:
            raise ValueError('Лишнее начисление')
        if kind == 'Продажа':
            units, price = _number(qty, 1), _number(cost)
            sales[ident] = units, price
            totals['sold'] += units
            totals['before'] += _number(amount) - units * price
        elif kind == 'Новая цена':
            _number(cost)
        elif kind == 'Возврат':
            returns[ident] = _number(qty, 1)
            totals['returned'] += returns[ident]
            totals['refund'] += _number(amount)
        elif kind == 'Компенсация':
            payments[ident] = _number(amount)
        elif kind == 'Сторно':
            _number(amount, 1)
        elif kind == 'Обратная доставка':
            totals['reverse'] += _number(amount)

    if not sales:
        raise ValueError('Нет исходной продажи')
    for sale, (units, _) in sales.items():
        if sum(returns[r] for r in children[sale]) > units:
            raise ValueError('Возвращено больше проданного')
    missing = []
    if not returns:
        missing.append('Нет сведений о возврате')
        for field in ('returned', 'refund', 'reverse', 'restored', 'compensation'):
            totals[field] = None
    for ret, units in returns.items():
        linked = children[ret]
        for kind, field in [('В оборот', 'restored'), ('Обратная доставка', 'reverse'),
                            ('Компенсация', 'compensation')]:
            if not any(events[k][1] == kind for k in linked):
                totals[field] = None
                missing.append(f'{ret}: нет подтверждения «{kind}»')
        restored = sum(_number(events[k][3]) for k in linked if events[k][1] == 'В оборот')
        if restored > units:
            raise ValueError('В оборот принято больше возвращённого')
        if totals['restored'] is not None:
            totals['restored'] += restored * sales[events[ret][2]][1]
    for payment, amount in payments.items():
        net = amount - sum(_number(events[k][4]) for k in children[payment])
        if net < 0:
            raise ValueError('Сторно превышает компенсацию')
        if totals['compensation'] is not None:
            totals['compensation'] += net
    return totals, missing


def project74(files: list[bytes]) -> list[dict]:
    """Один магазин и период продаж. События могут поступать в любом порядке."""
    scope = None
    groups, refs = defaultdict(dict), defaultdict(list)
    owners, conflicts = {}, set()
    try:
        for number, raw in enumerate(files, 1):
            sheets = read_xlsx(raw)
            if not sheets or dict(sheets[0].rows).get(1, {}).get(1) != _MARK:
                continue
            if len(sheets) != 1:
                return []
            rows = dict(sheets[0].rows)
            store, period = rows[1].get(2), rows[1].get(3)
            if not isinstance(store, str) or not store.isdigit() or not isinstance(period, str):
                return []
            start, end = period.split('/')
            if _day(start) > _day(end) or scope not in (None, (store, period)):
                return []
            scope = store, period
            if rows.get(2) != dict(enumerate(_HEAD, 1)):
                return []
            for n, row in sheets[0].rows:
                if n <= 2:
                    continue
                ident, day, sku, kind, parent, qty, amount, cost = (row.get(i) for i in range(1, 9))
                if any(not isinstance(v, str) or not v.strip() or v != v.strip() for v in (sku, ident)):
                    return []
                event = day, kind, parent, qty, amount, cost
                if max(row) > 8 or (kind == 'Продажа' and not (isinstance(day, str) and start <= day <= end)):
                    conflicts.add(sku)
                if ident in owners:
                    if groups[sku].get(ident) == event:
                        continue
                    conflicts.update((owners[ident], sku))
                owners[ident] = sku
                groups[sku][ident] = event
                refs[sku].append(f'Файл {number}, лист 1, строка {n} ({ident})')
    except (ReportError, ValueError):
        return []
    result = []
    for sku, events in sorted(groups.items()):
        try:
            if sku in conflicts:
                raise ValueError('Конфликт операций, колонок или периода продажи')
            totals, missing = _calculate(events)
        except ValueError as exc:
            totals, missing = dict.fromkeys(_FIELDS), [str(exc)]
        result.append(dict(store=scope[0], period=scope[1], sku=sku, refs=refs[sku],
                           missing=missing, **totals))
    return result

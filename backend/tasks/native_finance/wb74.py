"""Local training ledger only. Not an adapter for ordinary WB statements."""
from collections import defaultdict
from datetime import date

from .model import identifier, money
from .xlsx import ReportError, read_xlsx


MARK = 'Учебная сверка wb74'
HEADER = ('ID магазина', 'Код номенклатуры', 'Период продаж', 'Партия', 'Srid',
          'RRD ID', 'Исходный RRD ID', 'Операция', 'Дата', 'Количество',
          'Сумма, руб.', 'Себестоимость единицы, руб.', 'Возвращено по сверке',
          'Операций по компенсации')
PARENT = {'Возврат': 'Продажа', 'Обратная логистика': 'Возврат',
          'Возвращено в оборот': 'Возврат', 'Не в обороте': 'Возврат',
          'Компенсация': 'Возврат', 'Сторно компенсации': 'Компенсация'}
FIELDS = ('sold', 'returned', 'before', 'refund', 'reverse', 'restored', 'compensation')


def _count(value):
    n = int(identifier(value))
    if not 0 <= n <= 10**9 or str(n) != identifier(value):
        raise ValueError
    return n


def _cents(value):
    amount = money(value)
    if amount < 0 or amount * 100 > 2**53 - 1:
        raise ValueError
    return int(amount * 100)


def _day(value):
    day = date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError
    return day


def _calculate(out, events):
    # IDs identify operations; a shared SKU, batch or Srid alone never joins them.
    start, end = map(_day, out['period'].split('/'))
    children = defaultdict(list)
    sales = []
    for op, row in events.items():
        parent, kind, day = row[6:9]
        when = _day(day)
        if kind == 'Продажа':
            if parent or not start <= when <= end:
                raise ValueError
            sales.append(op)
            continue
        original = events.get(identifier(parent))
        if (not original or original[:5] != row[:5] or original[7] != PARENT[kind]
                or when < _day(original[8])):
            raise ValueError
        children[identifier(parent)].append(op)
    if not sales:
        raise ValueError

    totals = dict.fromkeys(FIELDS, 0)
    def gap(field, message):
        out['missing'].append(message)
        totals[field] = None

    def add(field, value):
        if totals[field] is not None:
            totals[field] += value

    for op in sales:
        sale = events[op]
        qty = _count(sale[9])
        expected = _count(sale[12])
        if not qty or expected > qty:
            raise ValueError
        add('sold', qty)
        # Sale amount is the documented proceeds AFTER original fees, BEFORE cost.
        cost = _cents(sale[11]) if sale[11] is not None else None
        if cost is None or sale[10] is None:
            gap('before', 'Не хватает начисления или исходной себестоимости: ' + op)
        else:
            add('before', _cents(sale[10]) - cost * qty)
        returned = sum(_count(events[r][9]) for r in children[op])
        if returned != expected:
            for field in FIELDS[1:]:
                if field != 'before':
                    totals[field] = None
            out['missing'].append('Не сходится количество возвратов: ' + op)
            continue
        add('returned', returned)
        for ret in children[op]:
            line = events[ret]
            units = _count(line[9])
            if not units:
                raise ValueError
            if line[10] is None:
                gap('refund', 'Нет суммы возврата: ' + ret)
            else:
                add('refund', _cents(line[10]))
            shipped = processed = count = 0
            for child in children[ret]:
                event = events[child]
                kind = event[7]
                if kind == 'Компенсация':
                    paid = _cents(event[10])
                    reversal = sum(_cents(events[s][10]) for s in children[child])
                    if reversal > paid:
                        raise ValueError
                    count += 1 + len(children[child])
                    add('compensation', paid - reversal)
                    continue
                n = _count(event[9])
                if not n:
                    raise ValueError
                if kind == 'Обратная логистика':
                    shipped += n
                    add('reverse', _cents(event[10]))
                else:
                    processed += n
                    if kind == 'Возвращено в оборот':
                        if cost is None:
                            gap('restored', 'Нет исходной себестоимости: ' + op)
                        else:
                            add('restored', n * cost)
            if shipped != units:
                gap('reverse', 'Сверьте обратную доставку: ' + ret)
            if processed != units:
                gap('restored', 'Не подтверждён статус товара после возврата: ' + ret)
            if line[13] is None or count != _count(line[13]):
                gap('compensation', 'Сверьте компенсации и сторно: ' + ret)
    out.update(totals)


def project74(files: list[bytes]) -> list[dict]:
    groups, seen, blocked, refs = defaultdict(dict), {}, set(), defaultdict(list)
    for index, raw in enumerate(dict.fromkeys(files), 1):
        sheets = read_xlsx(raw)
        if not sheets or not sheets[0].rows or sheets[0].rows[0] != (1, {1: MARK}):
            continue
        if len(sheets) != 1:
            return []
        rows = sheets[0].rows
        if len(rows) < 2 or rows[1] != (2, dict(enumerate(HEADER, 1))):
            return []
        for number, cells in rows[2:]:
            row = tuple(cells.get(i) for i in range(1, len(HEADER)+1))
            try:
                store, sku, period, batch, srid, op = map(identifier, row[:6])
            except ReportError:
                return []
            key = (store, sku, period)
            identity = (store, op)
            if identity in seen:
                old_key, old = seen[identity]
                if old == row:
                    continue
                blocked.update((old_key, key))
            seen[identity] = key, row
            groups[key][op] = row
            refs[key].append(f'Файл {index}, лист 1, строка {number} · RRD ID {op}')
    if len({(s, p) for s, _, p in groups}) > 1:
        return []
    result = []
    for key, events in sorted(groups.items()):
        store, sku, period = key
        out = dict(store=store, sku=sku, period=period, refs=refs[key], missing=[])
        try:
            if key in blocked:
                raise ValueError
            _calculate(out, events)
        except (ReportError, ValueError, KeyError, TypeError, ArithmeticError):
            out.update(dict.fromkeys(FIELDS))
            out['missing'] = ['Проверьте конфликт операций, связь партии, даты и суммы.']
        result.append(out)
    return result

"""Delivery screening on admitted sheets. Supplemental fields are not assumed native."""
from collections import Counter
from dataclasses import replace
import re

from .delivery200 import Delivery, expensive_deliveries
from .model import norm, single_header, money, identifier
from .xlsx import ReportError


class Missing(ValueError):
    pass


def _cell(header, row, name):
    columns = [c for c, value in header.items() if norm(value) == norm(name)]
    if len(columns) != 1 or row.get(columns[0]) in (None, ''):
        raise Missing(f'Нужно одно заполненное поле «{name}».')
    return identifier(row[columns[0]])


def _ozon(books, store):
    from . import ozon
    from .logistics_growth_ozon import _HEADER, _GROUP, _accrual
    from .report_preview import _ozon_shop_id
    from .sku_logistics_ozon import _DIRECT, _REVERSE

    for idx, sheets in enumerate(books.values(), 1):
        for tab, sheet in enumerate(sheets, 1):
            hit = single_header(sheet, _HEADER)
            if not hit:
                continue
            start, cols = hit
            head = sheet.rows[start][1]
            _, bounds = ozon._coverage(sheet.rows[:start], monthly=False)
            period = bounds[0].isoformat()[:7] if bounds else None
            if not period or _accrual(sheet, period, store, _ozon_shop_id) is None:
                raise Missing('Проверьте ID магазина, месяц и итог отчёта Ozon по начислениям.')
            final = next(c for c, v in head.items() if norm(v) in ozon._FINAL)
            for n, row in sheet.rows[start+1:]:
                if norm(row.get(cols[ozon._GROUP])) != _GROUP:
                    continue
                kind = norm(row.get(cols[ozon._KIND]))
                amount = -money(row[final])
                if not amount:
                    continue
                if kind not in _DIRECT | _REVERSE:
                    raise Missing('Нужно однозначное направление доставки и привязка всех сторно.')
                yield (idx, tab, n, head, row, period, _cell(head, row, 'SKU'),
                       _cell(head, row, 'Номер отправления'),
                       'forward' if kind in _DIRECT else 'reverse', amount)


def _yandex(books, store):
    from . import yandex as ym
    from .sku_logistics_ym import _KINDS

    for idx, sheets in enumerate(books.values(), 1):
        report = ym.parse_workbook(sheets)
        if report.format != 'ym_services':
            continue
        if report.external_store_id != store or not report.scope or report.total != report.reported_total:
            raise Missing('Проверьте магазин, месяц и итог отчёта об услугах ЯМ.')
        coverage = ym._Coverage()
        for tab, sheet in enumerate(sheets, 1):
            signed = {}
            if ym._service_part(sheet, coverage, signed_lines=signed) is None:
                continue
            start, _ = single_header(sheet, (ym._STORE, ym._ACT))
            head = sheet.rows[start][1]
            rows = dict(sheet.rows)
            for kind, entries in signed.items():
                if kind not in _KINDS:
                    if 'сторно' in kind or 'корректиров' in kind:
                        raise Missing('Нужна привязка корректировок к доставкам ЯМ.')
                    continue
                for n, amount in entries:
                    if not amount:
                        continue
                    row = rows[n]
                    yield (idx, tab, n, head, row, report.scope, _cell(head, row, ym._SKU),
                           _cell(head, row, 'ID доставки'), _KINDS[kind], amount)


def _wb(books, store):
    from . import sku_basis_wb as wb, return_basis_wb as returns

    summaries, details = wb._read_documents(books, store)
    wb._scope(summaries, details)
    checked = returns._fee_controls(books, details)['logistics']
    positions = {id(sheet): (idx, tab) for idx, sheets in enumerate(books.values(), 1)
                 for tab, sheet in enumerate(sheets, 1)}
    by_doc = {doc: (positions[id(sheet)], sheet.rows[head][1], dict(body))
              for doc, (_, sheet, head, _, body) in details.items()}
    for line in returns._lines(summaries, details):
        if line.delivery_kind is None or line.delivery_amount == 0:
            continue
        if (line.doc not in checked or not line.identity or not line.operation
                or line.delivery_kind not in ('forward', 'reverse') or line.delivery_amount is None):
            raise Missing('Сверьте доставку WB со сводкой, направление, SKU, Srid и RRD ID.')
        (idx, tab), head, rows = by_doc[line.doc]
        yield (idx, tab, line.number, head, rows[line.number], line.span, line.sku,
               line.srid, line.delivery_kind, line.delivery_amount)


def _rub(value):
    return f'{value // 100},{value % 100:02d} ₽'


def _ref(ref):
    return f'{ref[0]} · {ref[1]} · строка {ref[2]}'


def project(market, store, books, preview):
    """Use only the admitted store and sheets; intake periods are attached later."""
    current = []
    try:
        by_key = {}
        sizes = Counter()
        reader = {'wildberries': _wb, 'ozon': _ozon, 'yandex': _yandex}[market]
        for idx, tab, n, head, row, period, sku, operation, direction, amount in reader(books, store):
            ref = (f'XLSX №{idx}', f'лист {tab}', n)
            current = [_ref(ref)]
            route = _cell(head, row, 'Маршрут доставки')
            tariff = _cell(head, row, 'Тарифная группа доставки')
            qty = _cell(head, row, 'Единиц в доставке')
            if not re.fullmatch('[1-9][0-9]{0,8}', qty):
                raise Missing('Уточните целое положительное количество единиц в доставке.')
            if (norm(_cell(head, row, 'Полная стоимость доставки подтверждена')) != 'да'
                    or amount <= 0 or amount * 100 != int(amount * 100)):
                raise Missing('Нужна полная стоимость одной доставки в копейках с учётом корректировок.')
            key = operation, direction
            row_data = Delivery(market, store, period, operation, sku, direction, route, tariff,
                                int(qty), int(amount * 100), (ref,), True)
            if key in by_key:
                old = by_key[key]
                if old != replace(row_data, refs=old.refs):
                    current.append(_ref(old.refs[0]))
                    raise Missing('Разные данные одной доставки: сверьте ID, период и итог операции.')
                continue
            by_key[key] = row_data
            sizes[period, sku, direction, route, tariff, qty] += 1
        if not by_key:
            raise Missing('Нужны строки доставки: ' + {
                'ozon': 'отчёт по начислениям с номером отправления и SKU.',
                'wildberries': 'детализация WB с RRD ID, Srid и SKU.',
                'yandex': 'отчёт об услугах с ID доставки и SKU.'}[market])
        largest = max(sizes.values())
        if largest < 6:
            raise Missing(f'Сопоставимых доставок максимум {largest} из 6. Нужны один период, SKU, '
                          'направление, маршрут, тарифная группа и одинаковое количество единиц.')
        flags = expensive_deliveries(by_key.values())
        screened = sum(n for n in sizes.values() if n >= 6)
        lines = [f'Проверено доставок: {screened} из {len(by_key)}. Сигналов: {len(flags)}. '
                 'Порог: от +50% к верхней медиане минимум пяти других доставок и выше их верхнего квартиля. '
                 'Отклонение не означает убыток.']
        refs = [] if flags else [_ref(d.refs[0]) for d in by_key.values()][:16]
        for f in flags:
            source = _ref(f['refs'][0])
            basis = _ref(f['medianRefs'][0])
            refs.extend((source, basis, _ref(f['upperQuartileRefs'][0])))
            label = 'прямая' if f['direction'] == 'forward' else 'обратная'
            lines.append(f"{f['period']} · SKU {f['sku']} · {label} доставка {f['operation']} · "
                         f"{f['route']}, {f['tariff']}, {f['units']} ед. · {source}: {_rub(f['cents'])}. "
                         f"Верхняя медиана по {f['peerCount']} другим: {_rub(f['upperMedianCents'])} "
                         f"({basis}). Отклонение +{_rub(f['deviationCents'])}. {f['action']}")
        return dict(status='ok', lines=lines, refs=list(dict.fromkeys(refs)))
    except Missing as exc:
        return dict(status='hold', lines=[str(exc)], refs=current)
    except (ReportError, ArithmeticError, ValueError, TypeError, KeyError, StopIteration):
        return dict(status='hold', lines=['Сверьте магазин, период и итог расходов на доставку с детализацией.'], refs=current)

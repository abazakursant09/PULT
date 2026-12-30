"""Join a dated inventory snapshot to admitted financial forms, never to other stores."""
from datetime import date
from . import demand201
from .xlsx import ReportError


def parse(market, sheets, store):
    from . import wb202, ozon202, ym202
    parser = {'wildberries': wb202, 'ozon': ozon202, 'yandex': ym202}[market]
    from .forms203 import adapt, daily_wb
    rows = parser.parse_history(adapt(market, sheets), store)
    if market == 'wildberries':
        daily = daily_wb(sheets, store)
        if daily and rows:
            raise ReportError('WB: в одном файле два представления остатков. Не складываем их.')
        rows = daily or rows
    if rows is None:
        return None
    if not rows:
        raise ReportError('В складском отчёте нет подтверждённых остатков.')
    return rows


def combine(snapshots, end, positions, start=None):
    from .merge210 import merge
    result = []
    for raw, rows in snapshots:
        for row in rows:
            if not (start or end) <= row['date'] <= end or end > date.today().isoformat():
                raise ReportError(f'Нужен снимок остатков на конец последнего периода: {end}.')
            key = row['sku'], ' '.join(row['warehouse'].casefold().split()), row['date']
            if not all(key):
                raise ReportError('Повтор SKU на одном складе. Оставьте одну версию складской выгрузки.')
            if type(row['available']) is not int or row['available'] < 0:
                raise ReportError('Проверьте доступный остаток в штуках.')
            result.append(dict(row, ref=f"Файл {positions[raw]}, {row['ref']}"))
    result=merge([result])
    if result is None or len({(r['date'],r['sku'],' '.join(r['warehouse'].casefold().split())) for r in result})!=len(result):
        raise ReportError('Повтор SKU на одном складе. Сверьте версии складской выгрузки.')
    if result and max(r['date'] for r in result) != end:
        raise ReportError(f'Добавьте снимок остатков за {end}.')
    return sorted(result, key=lambda r: (r['date'], r['sku'], r['warehouse']))


def enrich(market, books, preview, rows):
    if not rows:
        return []
    basis = preview.get('skuBasis') or {}
    sales, days = {}, None
    if market != 'yandex' and (basis.get('rows') or market == 'ozon'):
        try:
            if basis.get('rows'):
                start, end, quantities, _ = demand201._basis(basis)
            elif market == 'ozon':
                start, end, quantities, _ = demand201._accruals(books, preview.get('comparison') or {})
            span = (end - start).days + 1
            if end.isoformat() == rows[0]['date'] and span >= 7 and end < date.today():
                sales, days = quantities, span
        except (ReportError, KeyError, TypeError, ValueError, IndexError, OverflowError):
            pass
    return [dict(row, sold=sales.get(row['sku'], (None,))[0], days=days if row['sku'] in sales else None,
                 sales_refs=sales.get(row['sku'], (None, []))[1]) for row in rows]


def checks(market, books, preview, stocks):
    from . import risk202, purchase202
    end = max(row['date'] for row in stocks)
    latest = [row for row in stocks if row['date'] == end]
    rows = enrich(market, books, preview, latest)
    from .history203 import project
    trend = project(market, stocks, rows)
    refs = list(dict.fromkeys(source for row in rows for source in [row['ref'], *row['sales_refs']]))
    if market == 'wildberries':
        # "Остаток" does not specify whether reservations were subtracted.
        summary = [f"Остатки на {rows[0]['date']} · количество по отчёту WB, без подтверждения свободного остатка."]
        summary.extend(f"SKU {r['sku']} · {r['warehouse']}: {r['available']} шт." for r in rows)
        return dict(turnover=trend,shortage=dict(status='ok', lines=summary[:12], refs=refs[:16],
                                  omitted=max(0,len(summary)-12)),
                    supply=dict(status='hold', lines=['Проверьте, сколько единиц свободно от резерва. По колонке «Остаток» нельзя определить срок покрытия и объём закупки.'],
                                refs=[], omitted=0))
    result = {'turnover':trend}
    for key, module in [('shortage', risk202), ('supply', purchase202)]:
        lines = module.assess(rows)
        if key == 'shortage':
            lines = [f"Остатки на {rows[0]['date']} · SKU: {len({r['sku'] for r in rows})} · складов: {len({r['warehouse'] for r in rows})}.", *lines]
        result[key] = dict(status='ok', lines=lines[:12], refs=refs[:16], omitted=max(0,len(lines)-12))
    return result

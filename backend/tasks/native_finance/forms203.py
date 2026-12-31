"""Native vocabulary, strict identity. No date, store or stock inferred from filenames."""
from dataclasses import replace
from .model import norm, identifier
from .xlsx import ReportError

_ALIASES = {
    'ozon': ({'sku', 'название склада', 'доступный к продаже товар'},
             {'название склада':'Склад', 'доступный к продаже товар':'Доступно к продаже',
              'резерв':'В резерве'}),
    'yandex': ({'ваш sku', 'склад', 'остаток'}, {'остаток':'Доступно для продажи','резерв':'В резерве'}),
}


def adapt(market, sheets):
    if market not in _ALIASES:
        return sheets
    required, mapping = _ALIASES[market]
    result = []
    for sheet in sheets:
        rows = list(sheet.rows)
        for i, (n, row) in enumerate(rows[:30]):
            if not required.issubset(map(norm, row.values())):
                continue
            if market == 'ozon' and not any('id магазина' in map(norm, r.values()) for _,r in rows[:i]):
                raise ReportError('Ozon: складская таблица распознана, но не подтверждён магазин. Не меняйте XLSX.')
            rows[i] = n, {k:mapping.get(norm(v),v) for k,v in row.items()}
            break
        result.append(replace(sheet, rows=tuple(rows)))
    return tuple(result)


def daily_wb(sheets, store):
    """Date columns in a daily balance detail. Never sum sizes, modes, or a summary into the same row."""
    from .wb202 import _date, _amount
    result = []
    for tab, sheet in enumerate(sheets, 1):
        for i, (_, head) in enumerate(sheet.rows[:40]):
            labels = [norm(v) for v in head.values()]
            if 'артикул wb' not in labels or 'склад' not in labels or 'остаток' in labels:
                continue
            dates = {}
            for c, v in head.items():
                try:
                    dates[c] = _date(sheet, v)
                except ReportError:
                    pass
            if not dates:
                continue
            ids = {identifier(r.get(c+1)) for _, r in sheet.rows[:i]
                   for c,v in r.items() if norm(v)=='id магазина'}
            if ids != {store} or sheet.reviewed_shop not in (None,store):
                raise ReportError('WB: в истории остатков не подтверждён магазин.')
            cols = {norm(v):c for c,v in head.items() if c not in dates and norm(v)}
            if (set(cols) != {'артикул wb','склад'} or len(set(dates.values())) != len(dates)
                    or labels.count('артикул wb') != 1 or labels.count('склад') != 1):
                raise ReportError('WB: неоднозначная детализация остатков по датам и складам.')
            if len(dates)*len(sheet.rows[i+1:]) > 50000:
                raise ReportError('WB: разделите историю остатков на несколько периодов.')
            for n,row in sheet.rows[i+1:]:
                if not any(v not in (None,'') for v in row.values()):
                    continue
                sku, warehouse = (identifier(row.get(cols[k])) for k in ('артикул wb','склад'))
                if not sku or not warehouse:
                    raise ReportError('WB: строка остатков без артикула или склада.')
                for col,day in dates.items():
                    result.append(dict(date=day,sku=sku,warehouse=warehouse,available=_amount(row.get(col)),
                                       incoming=None,reserved=None,ref=f'Лист {tab} · строка {n} · {day}'))
            if not result:
                raise ReportError('WB: в истории нет строк остатков.')
            break
    return result or None

"""Opt-in synthetic extension. Never add cohort corrections to an already settled report."""
from .xlsx import ReportError, read_xlsx
from .native_intake import build_configured_intake_preview


def preview74(market, store, raw_books, selected, *, reviewed_path):
    normal, returns = [], []
    tag = {'wildberries':'wb','yandex':'ym','ozon':'ozon'}[market]
    for raw in raw_books:
        sheet = read_xlsx(raw)[0]
        if sheet.rows and str(sheet.rows[0][1].get(1,'')).startswith('Учебная сверка '):
            if sheet.rows[0][1][1] != 'Учебная сверка '+tag+'74':
                raise ReportError('Площадка в сверке возвратов не совпадает.')
            returns.append(raw)
        else:
            normal.append(raw)
    view = build_configured_intake_preview(market,store,normal,selected,reviewed_path=reviewed_path)
    if not returns:
        return view
    from . import wb74, ozon74, ym74
    adapter = {'wb':wb74,'ym':ym74,'ozon':ozon74}[tag]
    records = adapter.project74(returns)
    period = max(view['intake']['periods'])
    seen = set()
    for r in records:
        if str(r.get('store')) != str(store) or r.get('period') != period:
            raise ReportError('Проверьте магазин и период исходных продаж.')
        if not r.get('sku') or r['sku'] in seen:
            raise ReportError('Нет однозначной сверки по товару.')
        seen.add(r['sku'])
    if not seen:
        raise ReportError('Добавьте связанные продажи и возвраты.')
    if any(r.get('missing') or not r.get('refs') for r in records):
        raise ReportError('Не подтверждены все операции по возвратам.')
    # Preserve the exact upload order for the history verifier. Auxiliary books
    # are evidence for this cohort, never another financial window.
    docs = iter(view['documentReview']['documents'])
    merged, known = [], set()
    for index, raw in enumerate(raw_books, 1):
        if raw in returns:
            merged.append(dict(index=index, status='duplicate' if raw in known else 'accepted',
                               periods=[], form='Возвраты покупателей',
                               note='Учебная сверка партии. Не входит в начисления.'))
            known.add(raw)
        else:
            merged.append(dict(next(docs), index=index))
    view['documentReview']['documents'] = merged
    view['intake']['files'] += len(known)
    view['returns74'] = records
    return view

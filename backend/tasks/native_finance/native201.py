"""Read-only expense checks over native, store-bound XLSX projections."""
from .delivery_watch import cents
from .expense_audit import rub


def _sources(row):
    return [s for s in (row.get('refs') or ()) if isinstance(s, str) and s.strip()]


def _delivery(view):
    data = view.get('skuLogistics') or {}
    period = data.get('period')
    if not period or period != (view.get('skuBasis') or {}).get('period') or data.get('unmatched') != 0:
        return
    for row in data.get('rows', ()):
        sku = row.get('sku')
        refs = _sources(row)
        if not sku or not refs or row.get('status') not in ('reduced', 'crossed', 'deeper', 'no-drop'):
            continue
        counts = row.get('operations') or {}
        parts = []
        total = 0
        for direction, title in [('forward', 'Прямая доставка'), ('reverse', 'Обратная доставка')]:
            n = counts.get(direction)
            value = cents(row.get(direction))
            if type(n) is not int or n < 0 or value is None or value < 0 or (not n and value):
                break
            total += value
            if n:
                # Round the displayed mean once; never reconstruct a total from it.
                mean = (2 * value + n) // (2 * n)
                parts.append(f'{title}: {rub(value)} за {n} оп. · в среднем {rub(mean)} за операцию.')
        else:
            if parts and total == cents(row.get('drag')) and row.get('action'):
                return [f'{period} · SKU {sku} · по связанным операциям.', *parts, row['action']], refs[:8]

def _ads(view, market):
    review = view.get('adReview') or {}
    period = review.get('period')
    candidates = []
    for row in review.get('rows', ()):
        old, new = cents(row.get('previous')), cents(row.get('spent'))
        refs = list(dict.fromkeys(_sources(row)))
        if not period or not row.get('label') or len(refs) < 2 or old is None or new is None:
            continue
        label = row['label']
        if row.get('sku'):
            label += f" · SKU {row['sku']}"
        candidates.append((new - old, label, old, new, refs))
    # Direct accrual comparison is already net of credits and in kopecks.
    # Never combine it with its own article breakdown.
    if not review.get('rows'):
        pair = view.get('comparison') or {}
        ads = pair.get('ads') or {}
        dates, groups = pair.get('dates') or [], ads.get('refs') or []
        if (market == 'ozon' and len(dates) == len(groups) == 2 and all(dates)
                and dates[0] != dates[1] and all(isinstance(g, (list, tuple)) and g for g in groups)):
            old, new = ads.get('before'), ads.get('spend')
            if all(str(v).isdigit() for v in (old, new)):
                refs = [f"Начисления · {date} · строки " + ', '.join(map(str, numbers))
                        for date, numbers in zip(dates, groups)]
                period = ' → '.join(dates)
                candidates.append((int(new)-int(old), 'Реклама после зачислений', int(old), int(new), refs))
    if not candidates:
        return
    delta, label, old, new, refs = max(candidates, key=lambda a: abs(a[0]))
    sign = '+' if delta > 0 else ''
    return [
        f'{period} · {label}: предыдущий период {rub(old)} → текущий {rub(new)} · разница {sign}{rub(delta)}.',
        'Сверьте списания и возвраты по этой статье в указанных строках обоих периодов. '
        'По изменению расходов нельзя судить об окупаемости.',
    ], refs


_HINT = {
    'wildberries': 'Добавьте недельную сводку и соответствующую детализацию WB с операциями доставки.',
    'ozon': 'Добавьте отчёты о начислениях Ozon за два соседних периода со строками продвижения.',
    'yandex': 'Добавьте «По стоимости услуг» за два соседних месяца с продвижением или свяжите доставку с заказами.',
}


def project(market, store, books, preview):
    """Use only the current admitted preview, before intake metadata is attached."""
    if market not in _HINT or not store or not books:
        return dict(status='hold', lines=['Выберите магазин и загрузите его отчёты XLSX.'], refs=[])
    lines, refs = [], []
    delivery = _delivery(preview)
    if market == 'ozon' and not delivery:
        pair = preview.get('comparison') or {}
        drivers = pair.get('drivers') or {}
        sources = list(dict.fromkeys(pair.get('deliveryRefs') or []))
        if (len(sources) == 2 and all(isinstance(s, str) and s.strip() for s in sources)
                and drivers.get('headline') and drivers.get('detail') and drivers.get('bridge')):
            delivery = ([drivers['headline'], drivers['detail'],
                         'Сверьте число начислений и среднюю сумму по каждому виду доставки в обоих отчётах.'], sources)
    for result in (delivery, _ads(preview, market)):
        if result:
            messages, sources = result
            lines.extend(messages)
            refs.extend(sources)
    if not refs:
        return dict(status='hold', lines=[_HINT[market]], refs=[])
    return dict(status='ok', lines=lines, refs=list(dict.fromkeys(refs)))

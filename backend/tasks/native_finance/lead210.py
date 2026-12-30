"""Observed order-to-availability lag for a single store, marketplace and SKU."""
from datetime import date


def _day(value):
    if isinstance(value, str):
        try:
            day = date.fromisoformat(value)
        except ValueError:
            return None
        if day.isoformat() == value:
            return day
    return None


def lead(rows, market, store, sku, end):
    cutoff = _day(end)
    if cutoff is None:
        return dict(days=None, count=0, reason='Укажите дату среза в формате ГГГГ-ММ-ДД.')
    if market not in ('wildberries', 'ozon', 'yandex') or not all(
            isinstance(k, str) and k.strip() for k in (store, sku)):
        return dict(days=None, count=0, reason='Уточните площадку, магазин и SKU.')

    seen, conflicts = {}, set()
    for row in rows:
        if (row.get('market'), row.get('store'), row.get('sku')) != (market, store, sku):
            continue
        batch = row.get('batch')
        if not isinstance(batch, str) or not batch.strip():
            continue
        batch = batch.strip()
        ordered, available = _day(row.get('ordered')), _day(row.get('available'))
        if (ordered and ordered > cutoff) or (available and available > cutoff):
            continue
        evidence = ordered, available, row.get('complete') is True
        if seen.setdefault(batch, evidence) != evidence:
            conflicts.add(batch)

    spans = sorted((available - ordered).days
                   for batch, (ordered, available, complete) in seen.items()
                   if batch not in conflicts and complete and ordered and available and ordered <= available)
    count = len(spans)
    if conflicts:
        return dict(days=None, count=count, reason='Расхождение по одной партии: сверьте даты и статус завершения.')
    if count < 2:
        return dict(days=None, count=count, reason='Нужны две разные завершённые партии с датами заказа и доступности.')
    # Nearest rank ceil(0.9 * count), indexed from zero.
    return dict(days=spans[(9 * count - 1) // 10], count=count, reason='')

"""Current free inventory only. Scenario at the observed calendar-day rate."""


def _count(value):
    return type(value) is int and value >= 0


def _scenario(item):
    stock, sold, days, horizon, cost = (item.get(k) for k in ('stock', 'sold', 'days', 'horizon', 'cost'))
    for value, minimum, hint in (
        (stock, 0, 'Подтвердите свободный остаток. Общий баланс и поставки в пути не заменяют его.'),
        (sold, 0, 'Уточните количество продаж SKU за период.'),
        (days, 1, 'Уточните число календарных дней в периоде продаж.'),
        (horizon, 1, 'Укажите горизонт расчёта в календарных днях.'),
    ):
        if not _count(value) or value < minimum:
            return dict(extra=None, value=None, line='Избыток не определён. ' + hint)

    need = (sold * horizon + days - 1) // days
    # Same free-minus-demand convention as assortment.classify, without future receipts.
    extra = max(0, stock - need)
    value = extra * cost if _count(cost) else None
    line = (f'При прежнем темпе ({sold} ед. за {days} календ. дн.) на {horizon} дн. '
            f'потребуется {need} ед. Свободно {stock} ед., возможный избыток — {extra} ед.')
    if value is None:
        line += ' Для оценки в рублях укажите себестоимость единицы SKU.'
    else:
        line += f' По себестоимости: {value // 100},{value % 100:02d} ₽. Это не убыток.'
    return dict(extra=extra, value=value, line=line)


def assess(items):
    """One already consolidated row per SKU in the admitted store and period."""
    result = {}
    for item in items:
        sku = item['sku']
        if sku in result:
            result[sku] = dict(extra=None, value=None, line='Повтор SKU: сверьте остатки и продажи магазина.')
        else:
            result[sku] = _scenario(item)
    return result

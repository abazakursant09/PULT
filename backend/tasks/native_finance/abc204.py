"""Store-period ABC/XYZ, matching frontend/lib/native-finance/assortment.ts.

The caller supplies aligned full weeks. Counts alone cannot prove calendar
coverage. Missing turnover makes the store denominator unknown; XYZ remains
independent of that denominator.
"""


def _abc(values):
    if any(type(x) is not int for x in values):
        return None
    positive = sorted((x for x in values if x > 0), reverse=True)
    total = sum(positive)
    prior = 0
    classes = {}
    for value in positive:
        # All tied SKUs enter at the cumulative share before the first tie.
        if value not in classes:
            classes[value] = ('A' if 100 * prior < 80 * total else
                              'B' if 100 * prior < 95 * total else 'C')
        prior += value
    return classes


def _xyz(weekly):
    if (not isinstance(weekly, list) or len(weekly) < 4
            or any(type(x) is not int or x < 0 for x in weekly)):
        return None, 'нужны минимум 4 полные сопоставимые недели без пропусков'
    total = sum(weekly)
    if not total:
        return None, 'нет продаж за полные недели'
    # Population CV squared = (n * sum(x²) - sum(x)²) / sum(x)².
    # Compare exactly at 10% and 25%, including both upper boundaries.
    square = total * total
    spread = len(weekly) * sum(x * x for x in weekly) - square
    group = 'X' if 100 * spread <= square else 'Y' if 16 * spread <= square else 'Z'
    return group, f'{group} за {len(weekly)} нед.'


def assess(items):
    """Classify a single shop and period; reject ambiguous SKU keys."""
    if len({item['market'] for item in items}) > 1:
        raise ValueError('Для ABC/XYZ нужна одна площадка.')
    classes = _abc([item.get('revenue') for item in items])
    result = {}
    for item in items:
        sku = item['sku']
        if not isinstance(sku, str) or not sku.strip() or sku in result:
            raise ValueError('Нужна одна строка на каждый SKU.')
        abc = None if classes is None else classes.get(item['revenue'])
        if classes is None:
            reason = 'не хватает выручки по части SKU магазина'
        else:
            reason = abc or 'нет положительного оборота по товару'
        xyz, stability = _xyz(item.get('weekly'))
        result[sku] = dict(abc=abc, xyz=xyz, line=(
            f'ABC по обороту до расходов: {reason}. XYZ — стабильность продаж: {stability}.'))
    return result

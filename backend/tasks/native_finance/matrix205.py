"""Store profit matrix. Caller supplies confirmed totals and aligned full weeks."""
from .abc204 import _abc


def _rub(n):
    return f"{'-' if n < 0 else ''}{abs(n) // 100},{abs(n) % 100:02d} ₽"


def _xyz(weeks, profit, lengths):
    if (not isinstance(weeks, list) or len(weeks) < 4
            or any(type(n) is not int for n in weeks)):
        return None, 'нужны минимум четыре полные недели прибыли без пропусков'
    if len(lengths) != 1:
        return None, 'разные недельные окна в магазине'
    if sum(weeks) != profit:
        return None, 'сумма недель не совпадает с прибылью периода'
    if profit <= 0:
        return None, 'нет положительной средней прибыли'
    # Population CV, same thresholds as abc204. Negative weeks remain signed.
    square = profit * profit
    spread = len(weeks) * sum(n * n for n in weeks) - square
    group = 'X' if 100 * spread <= square else 'Y' if 16 * spread <= square else 'Z'
    return group, f'{group} за {len(weeks)} нед.'


def assess(items):
    """ABC requires full store totals; XYZ also requires a reconciled SKU series."""
    if len({item['market'] for item in items}) > 1:
        raise ValueError('Нужна одна площадка для матрицы прибыли.')
    classes = _abc([item.get('profit') for item in items])
    lengths = {len(w) for item in items if isinstance(w := item.get('weekly_profit'), list) and w}
    result = {}
    for item in items:
        sku = item['sku']
        if not isinstance(sku, str) or not sku.strip() or sku in result:
            raise ValueError('Нужна одна запись на артикул.')
        profit = item.get('profit')
        if type(profit) is not int:
            result[sku] = dict(abc=None, xyz=None, line='Нет подтверждённой прибыли SKU за период.')
            continue
        abc = classes.get(profit) if classes is not None else None
        if profit < 0:
            label = f'Убыток {_rub(-profit)} · вне ABC'
        elif not profit:
            label = 'Нулевой результат · вне ABC'
        else:
            status = abc or 'нужна прибыль всех SKU магазина'
            label = f'Прибыль {_rub(profit)} · ABC: {status}'
        xyz, message = _xyz(item.get('weekly_profit'), profit, lengths)
        result[sku] = dict(abc=abc, xyz=xyz, line=f'{label}. XYZ — стабильность недельной прибыли: {message}.')
    return result


def clearance(item):
    """Optional scenario, kept out of confirmed historical profit."""
    fields = ('extra', 'cost', 'price', 'offer', 'fee_bps', 'variable', 'storage')
    values = [item.get(key) for key in fields]
    if any(type(n) is not int or n < 0 for n in values):
        return ['Для сравнения нужны объём, обе цены, себестоимость, комиссия, расходы продажи и хранения.']
    qty, cost, price, offer, bps, variable, storage = values
    if not qty or bps > 9999:
        return ['Проверьте объём распродажи и ставку комиссии.']

    def net(unit):
        fee = (unit * bps + 5000) // 10000
        return (unit - fee - cost - variable) * qty

    now, later = net(offer), net(price) - storage
    return [f'{qty} шт. · сейчас {_rub(now)}, позже с хранением {_rub(later)}.',
            f'Разница сейчас минус позже: {_rub(now - later)}. Сценарий при одинаковом объёме, не гарантия.']

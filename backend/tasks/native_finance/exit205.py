"""Screen for review, never automatic delisting. Weeks supplied oldest first."""


def _rub(cents):
    whole, fraction = divmod(abs(cents), 100)
    return f'{"−" if cents < 0 else ""}{whole},{fraction:02d} ₽'


def _sale(item):
    units = item.get('extra')
    if type(units) is not int or units <= 0:
        return 'Для сравнения распродажи нужен подтверждённый избыток больше нуля.'
    fields = ('cost', 'price', 'offer', 'fee_bps', 'variable', 'storage')
    values = [item.get(field) for field in fields]
    if any(type(v) is not int or v < 0 for v in values):
        return ('Для сравнения нужны себестоимость, обе цены, комиссия, расходы за единицу '
                'и избегаемое хранение за весь избыток.')
    cost, price, offer, bps, variable, storage = values
    if bps > 9999 or not 0 < offer < price:
        return 'Сверьте комиссию (0–9999 б.п.) и положительную цену распродажи ниже обычной.'

    def result(unit_price):
        fee = (unit_price * bps + 5000) // 10000
        return units * (unit_price - fee - cost - variable)

    now = result(offer)
    later = result(price) - storage
    delta = now - later
    comparison = ('сейчас выгоднее на ' + _rub(delta) if delta > 0 else
                  'позже выгоднее на ' + _rub(-delta) if delta < 0 else 'результаты равны')
    return (f'Сценарий продажи {units} ед., не гарантия: сейчас по {_rub(offer)} — {_rub(now)}, '
            f'позже по {_rub(price)} за вычетом хранения {_rub(storage)} — {_rub(later)}; '
            f'{comparison}.')


def assess(items):
    """Period profit and recent weeks are separate gates, not additive losses."""
    candidates, gaps = [], []
    seen = set()
    for item in items:
        sku = item['sku']
        if sku in seen:
            return [f'SKU {sku}: повтор позиции. Сверьте историю одного магазина до отбора.']
        seen.add(sku)
        profit = item.get('profit')
        weeks = item.get('weekly_profit')
        if type(profit) is not int:
            gaps.append(f'SKU {sku}: не подтверждён результат за период.')
        elif profit >= 0:
            continue
        elif (not isinstance(weeks, list) or len(weeks) < 2
              or any(type(v) is not int for v in weeks[-2:])):
            gaps.append(f'SKU {sku}: нужен результат каждой из двух последних полных недель.')
        elif max(weeks[-2:]) < 0:
            candidates.append((profit, sku, weeks[-2:], item))

    lines = []
    for profit, sku, weeks, item in sorted(candidates)[:3]:
        lines.append(f'SKU {sku} — кандидат на вывод: результат за период {_rub(profit)}, '
                     f'последние две недели подряд {_rub(weeks[0])} и {_rub(weeks[1])}. '
                     'Перед новой закупкой проверьте причины убытка. ' + _sale(item))
    if not seen:
        return ['Для отбора нужны результаты по SKU за период и за две последние полные недели.']
    if not lines and not gaps:
        return ['Кандидатов на вывод нет: не подтверждён убыток одновременно за период '
                'и за две последние недели подряд.']
    return lines + gaps[:3 - len(lines)]

"""Missing inputs for the current purchase calculation, not a document checklist."""

_SALES = {
    'wildberries': 'сверьте недельную сводку и детализацию WB в XLSX: «Количество» по продажам и возвратам',
    'ozon': 'добавьте сверенные формы реализации Ozon или два XLSX начислений с SKU и количеством продаж; проверьте возвраты в штуках',
    'yandex': 'подтвердите проданные и возвращённые единицы по SKU на ЯМ; суммы платежей не заменяют количество',
}


def needs(market, start, end, item):
    buy = item.get('buy208') or {}
    if buy.get('limit') is not None:
        return []
    data = item.get('auto207') or item
    period = f'{start} — {end}'
    hints = []
    reason = buy.get('reason') or ''
    conflict = 'Сверьте количество продаж и выкупленных единиц.' in reason
    if buy.get('needed') is None:
        if conflict:
            hints.append(f'{period}: сверьте количество продаж и выкупленных единиц по SKU.')
        elif data.get('sold') is None and buy.get('gain') is None:
            hints.append(f'{period}: {_SALES[market]}.')
        days = data.get('days')
        if type(days) is not int or days < 7:
            hints.append(f'{period}: выберите полный период продаж от 7 дней.')
        elif item.get('availableDays') != days:
            if market == 'wildberries':
                hints.append(f'{period}: нужно подтверждение ежедневного свободного наличия WB; общий остаток его не подтверждает.')
            elif item.get('availableDays') is None:
                hints.append(f'{period}: добавьте XLSX с ежедневными остатками по SKU и складам.')
            else:
                hints.append(f'{period}: проверьте дни без товара или выберите период с наличием каждый день.')
    missing = []
    if data.get('stock') is None:
        missing.append('свободный остаток')
    if item.get('incoming') is None:
        missing.append('количество в пути')
    if missing:
        hints.append(f'На {end} подтвердите ' + ' и '.join(missing) + ' в штуках.')
    costs = []
    if not data.get('cost'):
        costs.append('себестоимость единицы')
    if buy.get('gain') is None and not conflict:
        costs.append('полноту расходов и налогов по SKU')
    if costs:
        hints.append(f'{period}: на вкладке «Себестоимость» подтвердите ' + ' и '.join(costs) + '.')
    return hints

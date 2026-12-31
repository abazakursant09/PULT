from test_history203 import book, read
from test_mass85 import full85


def full87(market, following=False) -> list[bytes]:
    if not following:
        return full85(market)
    if market != 'ozon':
        raise ValueError('Следующее окно подготовлено только для Ozon')

    august = full85('ozon')[1]
    rows = [['Период: с 01.09.2026 по 30.09.2026'], ['ID магазина', '7100'],
            ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
             'Сумма итого, руб.', 'SKU', 'Название товара', 'Количество']]
    for i in range(400):
        sku = 100001 + i
        qty = 25 + i % 16 + (4 if i % 2 == 0 else -3)
        price = 110 + 10 * (i % 6)
        for group, kind, rate, count in (
            ('Продажи', 'Выручка', price, qty),
            ('Вознаграждение Ozon', 'Комиссия за продажу', -(price // 10), None),
            ('Услуги доставки', 'Логистика', -8, None),
            ('Продвижение и реклама', 'Оплата за клик', -6, None),
        ):
            rows.append([f'09{len(rows):06}', f'2026-09-{1+i%28:02}', group, kind,
                         rate * qty, sku, f'Товар {sku}', count])

    sheets = [[['Остатки на складах Ozon'], ['ID магазина', '7100'],
               ['Дата остатков', f'2026-09-{day:02}'],
               ['SKU', 'Название склада', 'Артикул', 'Название товара', 'Доступный к продаже товар', 'Резерв'],
               *[[100001+i, 'Склад А', f'S{i}', f'Товар {100001+i}', 6+i%11, 0]
                 for i in range(400)]] for day in range(1, 31)]
    return [august, book(rows), book(*sheets[:15]), book(*sheets[15:])]


def test_following87():
    view = read('ozon', full87('ozon', following=True))
    periods = ['2026-08-01/2026-08-31', '2026-09-01/2026-09-30']
    assert view['intake']['periods'] == periods
    rows = view['native81']
    assert len(rows) == 800
    august, september = [{r['sku']: r for r in rows if r['period'] == p} for p in periods]
    assert len(august) == 400 and august.keys() == september.keys()
    for i in range(400):
        sku = str(100001 + i)
        old, new = august[sku], september[sku]
        assert new['stock'] == 6 + i % 11
        assert new['qty'] - old['qty'] == (4 if i % 2 == 0 else -3)
        assert new['net'] != old['net']
        assert new['net'] == new['qty'] * (8500 + 900 * (i % 6))
    assert sum(r['qty'] for r in september.values()) == 13200
    assert sum(r['sales'] for r in september.values()) == 177480000
    assert sum(r['net'] for r in september.values()) == 141252000
    for month, expected in ((august, 73433800), (september, 73932000)):
        assert sum(r['net'] - 5100 * r['qty'] for r in month.values()) == expected

import pytest

from test_history203 import book, read
from test_mass83 import _table, wb81, ym81, _event, _pay, ym_services


MONTHS = ('2026-07', '2026-08')


def _ozon():
    files = []
    for t, month in enumerate(MONTHS):
        rows = [[f'Период: с 01.{month[-2:]}.2026 по 31.{month[-2:]}.2026'],
                ['ID магазина', '7100'],
                ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
                 'Сумма итого, руб.', 'SKU', 'Название товара', 'Количество']]
        for i in range(400):
            sku = 100001 + i
            qty = 20 + i % 16 + 5 * t
            price = 100 + 10 * (i % 6 + t)
            for group, kind, rate, count in (
                ('Продажи', 'Выручка', price, qty),
                ('Вознаграждение Ozon', 'Комиссия за продажу', -(price // 10), None),
                ('Услуги доставки', 'Логистика', -8, None),
                ('Продвижение и реклама', 'Оплата за клик', -6, None),
            ):
                rows.append([f'{month[-2:]}{len(rows):06}', f'{month}-{1+i%28:02}', group,
                             kind, rate * qty, sku, f'Товар {sku}', count])
        files.append(book(rows))

    sheets = [[['Остатки на складах Ozon'], ['ID магазина', '7100'],
               ['Дата остатков', f'2026-08-{day:02}'],
               ['SKU', 'Название склада', 'Артикул', 'Название товара', 'Доступный к продаже товар', 'Резерв'],
               *[[100001+i, 'Склад А', f'S{i}', f'Товар {100001+i}', 5+i%11, 0]
                 for i in range(400)]] for day in range(1, 32)]
    return files + [book(*sheets[:16]), book(*sheets[16:])]


def _wb():
    from test_stock85 import stock85

    templates = wb81()
    files = []
    for t, month in enumerate(MONTHS):
        start, end = month + '-01', month + '-31'
        header, summary = _table(templates[2*t])
        summary[2:4] = [start, end]
        quantities = [20 + i % 16 + 5*t for i in range(300)]
        units = sum(quantities)
        summary[6:] = [v * units for v in summary[6:]]
        fields, *operations = _table(templates[2*t+1])
        details = [fields]
        for i, qty in enumerate(quantities):
            key = t * 300 + i + 1
            for j, template in enumerate(operations):
                row = template.copy()
                row[1:3] = [start, end]
                row[8], row[13], row[18] = 100001+i, f'synthetic-sale-{key}', key*10+j
                # Перечисление, удержания, доставка, лояльность, количество,
                # хранение, обработка и валовая реализация из детализации WB.
                for col in (9, 10, 14, 15, 16, 17, 19, 21, 22, 23):
                    if row[col] is not None:
                        row[col] *= qty
                if row[12] is not None:
                    row[12] = f'synthetic-ad-{key}'
                if row[20] is not None:
                    row[20] = start
                details.append(row)
        files.extend([book([header, summary]), book(details)])
    return files + stock85(300)


def _ym():
    fields = _table(ym81()[1])[1]
    files, services = [], []
    for t, month in enumerate(MONTHS):
        day = month + '-25'
        orders = [['Месяц отчета', month], fields]
        payments, charges = [], []
        for i in range(300):
            key = t * 300 + i
            order, payment, sku = str(70001+key), str(80001+key), f'test-sku-{i+1}'
            payments.append(_event(str(50001+key), '200.00', order, sku, payment, day, day=day))
            orders.append([order, '910703', sku, '200.00', 1, payment, '200.00', day])
            charges.extend([('Доставка', 30+5*t, order, sku), ('Размещение товаров', 20, order, sku),
                            ('Буст продаж', 10, order, sku)])
        files.extend([_pay(payments, 60000, month=month), book(orders)])
        services.append(ym_services(month, day, charges))
    return files + services


def full85(market) -> list[bytes]:
    return {'ozon': _ozon, 'wildberries': _wb, 'yandex': _ym}[market]()


@pytest.mark.parametrize('market,n', [('ozon', 400), ('wildberries', 300), ('yandex', 300)])
def test_mass85(market, n):
    view = read(market, full85(market))
    periods = [f'{m}-01/{m}-31' for m in MONTHS]
    assert view['intake']['periods'] == periods
    rows = view['native81']
    assert len(rows) == 2*n
    before, after = [{r['sku']: r for r in rows if r['period'] == p} for p in periods]
    assert len(before) == n and before.keys() == after.keys()
    assert all(r['net'] is not None and r['refs'] for r in rows)
    if market == 'wildberries':
        for sku, a in before.items():
            b = after[sku]
            assert 20 <= a['qty'] < b['qty'] <= 40
            assert b['sales'] > a['sales']
            for r, delivery in ((a, 4000), (b, 7500)):
                q = r['qty']
                assert r['sales'] == 120000*q
                assert r['ads'] == 9800*q and r['logistics'] == delivery*q
                assert r['net'] == (100000 - delivery - 11100)*q
            assert b['net'] - 5100*b['qty'] > a['net'] - 5100*a['qty'] > 0
    if market != 'ozon':
        return
    for i in range(n):
        sku = str(100001+i)
        assert after[sku]['stock'] == 5+i%11
        profits = []
        for t, r in enumerate((before[sku], after[sku])):
            q = r['qty']
            assert 20 <= q <= 40
            assert r['sales'] == q * (10000 + 1000*(i%6+t))
            assert (r['ads'], r['logistics']) == (600*q, 800*q)
            assert r['net'] == r['sales'] * 9 // 10 - 1400*q
            profits.append(r['net'] - 5100*q)
        assert after[sku]['qty'] == before[sku]['qty'] + 5
        assert profits[1] > profits[0] > 0

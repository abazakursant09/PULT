"""Two overlapping XLSX windows per marketplace; August is the control month."""

import pytest

from test_history203 import book, read
from test_mass83 import _event, _pay, _table, ym_services
from test_mass87 import full87


def _wb_next(files):
    # Repeat July's volumes and tariffs with fresh September document IDs.
    header, summary = _table(files[0])
    summary[0] = 503
    summary[2:4] = ['2026-09-01', '2026-09-30']
    fields, *details = _table(files[1])
    for row in details:
        row[:3] = [summary[0], *summary[2:4]]
        row[13] = 'sep-' + row[13]
        row[18] += 10000
        if row[12] is not None:
            row[12] = 'sep-' + row[12]
        if row[20] is not None:
            row[20] = summary[2]
    return [*files[2:4], book([header, summary]), book([fields, *details])]


def _ym_next(files):
    month, day = '2026-09', '2026-09-25'
    orders = [['Месяц отчета', month], _table(files[3])[1]]
    payments, charges = [], []
    for i in range(300):
        order, payment, sku = str(70601+i), str(80601+i), f'test-sku-{i+1}'
        payments.append(_event(str(50601+i), '200.00', order, sku, payment, day, day=day))
        # The order report records dispatch, not confirmed units sold.
        orders.append([order, '910703', sku, '200.00', 1, payment, '200.00', day])
        charges.extend([('Доставка', 40, order, sku), ('Размещение товаров', 20, order, sku),
                        ('Буст продаж', 10, order, sku)])
    return [*files[2:4], _pay(payments, 60000, month=month), book(orders),
            files[5], ym_services(month, day, charges)]


def _window(market, files, periods, count):
    view = read(market, files)
    assert view['intake']['periods'] == periods
    rows = view['native81']
    assert len(rows) == 2 * count
    months = []
    for period in periods:
        batch = {r['sku']: r for r in rows if r['period'] == period}
        assert len(batch) == count
        assert all(r['refs'] and r['net'] is not None for r in batch.values())
        months.append(batch)
    return months


@pytest.mark.parametrize('market,count', [('ozon', 400), ('wildberries', 300), ('yandex', 300)])
def test_mass88(market, count):
    periods = ['2026-07-01/2026-07-31', '2026-08-01/2026-08-31', '2026-09-01/2026-09-30']
    files = full87(market)
    july, august = _window(market, files, periods[:2], count)
    following = {'ozon': lambda: full87('ozon', following=True),
                 'wildberries': lambda: _wb_next(files), 'yandex': lambda: _ym_next(files)}
    repeated, september = _window(market, following[market](), periods[1:], count)
    assert july.keys() == august.keys() == repeated.keys() == september.keys()
    for sku, original in august.items():
        # File positions and end-of-window stock evidence may change.
        for field in ('qty', 'sales', 'net', 'ads', 'logistics', 'refunds'):
            assert original[field] == repeated[sku][field], (market, sku, field)
        cycle = [july[sku], original, september[sku]]
        if market == 'yandex':
            assert all(r['qty'] is None and r['sales'] is None for r in cycle)
            assert [r['net'] for r in cycle] == [14000, 13500, 13000]
        elif market == 'wildberries':
            q = 20 + (int(sku) - 100001) % 16
            assert [r['qty'] for r in cycle] == [q, q + 5, q]
            assert [r['net'] for r in cycle] == [84900*q, 81400*(q+5), 84900*q]
        else:
            i = int(sku) - 100001
            q = 20 + i % 16
            assert [r['qty'] for r in cycle] == [q, q + 5, q + (9 if i % 2 == 0 else 2)]
            for r, rate in zip(cycle, (7600, 8500, 8500)):
                assert r['net'] == r['qty'] * (rate + 900 * (i % 6))

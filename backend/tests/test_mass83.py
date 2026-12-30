from decimal import Decimal

import pytest

from tasks.native_finance.xlsx import read_xlsx
from test_history203 import book, read
from test_mass82 import full82
from test_wb81 import full81 as wb81
from test_ym81 import full81 as ym81, _event, _pay, ym_services


def _table(raw):
    sheet, = read_xlsx(raw)
    width = max(max(row) for _, row in sheet.rows)
    return [[int(v) if isinstance(v, Decimal) and v == int(v) else v
             for v in (row.get(i) for i in range(1, width + 1))]
            for _, row in sheet.rows]


def _wb():
    templates = wb81()
    files = []
    for index, month in enumerate(('2026-07', '2026-08')):
        start, end = month + '-01', month + '-31'
        header, summary = _table(templates[2 * index])
        summary[2:4] = [start, end]
        summary[6:] = [v * 100 for v in summary[6:]]
        files.append(book([header, summary]))
        fields, *operations = _table(templates[2 * index + 1])
        details = [fields]
        for i in range(100):
            key = index * 100 + i + 1
            for j, template in enumerate(operations):
                row = template.copy()
                row[1:3] = [start, end]
                row[8] = 100001 + i
                row[13] = f'synthetic-sale-{key}'
                row[18] = key * 10 + j
                if row[12] is not None:
                    row[12] = f'synthetic-ad-{key}'
                if row[20] is not None:
                    row[20] = start
                details.append(row)
        files.append(book(details))
    return files


def _ym():
    fields = _table(ym81()[1])[1]
    files, services = [], []
    for index, month in enumerate(('2026-07', '2026-08')):
        day = month + '-25'
        orders = [['Месяц отчета', month], fields]
        payments, charges = [], []
        for i in range(100):
            key = index * 100 + i
            order, payment = str(70001 + key), str(80001 + key)
            sku = f'test-sku-{i + 1}'
            payments.append(_event(str(50001 + key), '200.00', order, sku, payment, day, day=day))
            orders.append([order, '910703', sku, '200.00', 1, payment, '200.00', day])
            charges.extend([('Доставка', 30 + index * 5, order, sku),
                            ('Размещение товаров', 20, order, sku),
                            ('Буст продаж', 10, order, sku)])
        files.extend([_pay(payments, 20000, month=month), book(orders)])
        services.append(ym_services(month, day, charges))
    return files + services


def full83(market) -> list[bytes]:
    """Два месяца: по одной книге Ozon, паре WB или трём формам ЯМ на месяц."""
    if market == 'ozon':
        return full82(100)
    if market == 'wildberries':
        return _wb()
    if market == 'yandex':
        return _ym()
    raise ValueError('Неизвестная площадка')


def stocked83():
    sheets = [[['Остатки на складах Ozon'], ['ID магазина', '7100'], ['Дата остатков', f'2026-08-{day:02}'],
               ['SKU', 'Название склада', 'Артикул', 'Название товара', 'Доступный к продаже товар', 'Резерв'],
               *[[100001+i, 'Склад А', f'S{i}', f'Товар {100001+i}', 0 if i == 5 and day == 31 else 8, 0]
                 for i in range(100)]] for day in range(1,32)]
    return full83('ozon') + [book(*sheets[:16]),book(*sheets[16:])]


def test_stock83():
    v=read('ozon',stocked83())
    rows={r['sku']:r['stock'] for r in v['native81'] if r['period'].startswith('2026-08')}
    assert rows == {str(100001+i): (0 if i==5 else 8) for i in range(100)}
    assert len(v['signals']['turnover']['lines'])<=12


def test_late_returns83():
    from test_wb75 import _files
    for mismatch in (False,True):
        v=read('wildberries',_files(mismatch=mismatch))
        row=v['native81'][-1]
        if not mismatch:
            assert row.get('returnFees83')==3500 and row.get('returnCount83')==2, (row,v['returns75'])
        else:
            assert row.get('returnFees83') is None


@pytest.mark.parametrize('market', ['ozon', 'wildberries', 'yandex'])
def test_mass83(market):
    view = read(market, full83(market))
    periods = ['2026-07-01/2026-07-31', '2026-08-01/2026-08-31']
    assert view['intake']['periods'] == periods
    rows = view['native81']
    assert len(rows) == 200
    before, after = [{r['sku'] for r in rows if r['period'] == p} for p in periods]
    assert len(before) == 100 and before == after
    for r in rows:
        assert r['refs'] and r['net'] is not None
        assert all(r[k] is None for k in ('barcode', 'pack', 'stock'))
        assert (r['name'] is None) == (market != 'ozon')
        assert (r['qty'] is None) == (market == 'yandex')
        assert (r['sales'] is None) == (market == 'yandex')
        assert r['ads'] is not None and r['logistics'] is not None
        assert r['refunds'] == (None if market == 'ozon' else 0)

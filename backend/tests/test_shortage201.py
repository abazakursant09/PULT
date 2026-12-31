"""Synthetic admissions using only the ordinary marketplace columns."""
from test_selfservice import read
from test_economy12 import wb_case, ym_case
from test_owner_pulse import reports
from test_native_finance_sku_fixtures import book
from tasks.native_finance.shortage201 import project
from tasks.native_finance.xlsx import read_xlsx


def _check(market, files):
    preview = read(market, files)
    books = {raw: read_xlsx(raw) for raw in files}
    return project(market, '910703' if market == 'yandex' else '7100', books, preview)


def _month(month):
    rows = [[f'Период: с 01.{month}.2026 по 31.{month}.2026'], ['ID магазина', '7100'],
            ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
             'Сумма итого, руб.', 'SKU', 'Группа товаров', 'Количество']]
    for i, qty in enumerate([1, 2 if month == '08' else 1]):
        day = f'2026-{month}-{10+i}'
        rows.append([month+str(2*i+1), day, 'Продажи', 'Сумма реализации', 100*qty, 42, 'Книги', qty])
        rows.append([month+str(2*i+2), day, 'Услуги доставки', 'Логистика', -20, 42, 'Книги', 1])
    return book(rows)


def test_realization_not_shipping_and_not_both_months():
    files = [_month('07'), _month('08')]
    out = _check('ozon', files)
    assert out == _check('ozon', files[::-1] + files)
    assert out['status'] == 'ok' and len(out['refs']) == 2
    assert 'SKU 42' in out['lines'][2] and 'до возвратов: 3 ед.' in out['lines'][2]
    assert [ref.split()[-1] for ref in out['refs']] == ['4', '6']


def test_only_fees_are_not_sales():
    out = _check('ozon', reports('ozon')[0])
    assert out['status'] == 'hold' and not out['refs']
    assert 'Сумма реализации' in out['lines'][0]


def test_wb_sales_do_not_establish_inventory():
    files = wb_case()
    out = _check('wildberries', files)
    assert out['status'] == 'ok' and out['refs']
    assert 'SKU 321' in out['lines'][2] and '2 ед.' in out['lines'][2]
    assert 'остаток' in out['lines'][0] and 'не оценены' in out['lines'][0]
    assert '4 полные' in out['lines'][1]


def test_ym_payment_is_not_a_unit_or_compensation():
    out = _check('yandex', ym_case())
    assert out['status'] == 'ok' and 'строка' in out['refs'][0]
    assert 'SKU test-sku' in out['lines'][2] and '89,00 ₽' in out['lines'][2]
    assert 'Количество единиц не подтверждено' in out['lines'][2]

from pathlib import Path
from runpy import run_path

from tasks.native_finance.report_preview import build_report_preview
from tasks.native_finance.ozon66 import project
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_charges import book


PERIOD = '2026-08-01/2026-08-31'


def _run(files, selected=PERIOD):
    view = build_report_preview('ozon', '7100', files)
    books = {raw: read_xlsx(raw) for raw in files}
    rows = project(view, books)
    view['intake'] = dict(market='ozon', periods=selected.split(','))
    assert project(view, books) == rows
    return rows


def _book(*lines):
    rows = [['Период: с 01.08.2026 по 31.08.2026'], ['ID магазина', '7100'],
            ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
             'Сумма итого, руб.', 'SKU', 'Количество']]
    for group, kind, amount, sku, qty in lines:
        rows.append([str(len(rows)), '2026-08-25', group, kind, amount, sku, qty])
    return book(rows)


def test_books65_latest_only():
    script = Path(__file__).resolve().parents[2] / 'frontend/scripts/books65.py'
    files, selected = run_path(str(script))['books65']('ozon')
    rows = _run(files[::-1], selected)
    assert [(r['sku'], r['sales'], r['qty'], r['amount']) for r in rows] == [
        ('42', 45000, 2, 32600), ('43', 34000, 1, 31000)]
    assert all(r['period'] == PERIOD and r['complete'] and not r['missing'] for r in rows)
    assert [(r['ads'],r['previous67']['amount']) for r in rows] == [(1900,42500),(1000,27000)]
    assert all(len(r['refs']) == 3 and 'до себестоимости' in r['detail'] for r in rows)


def test_signed_bookings_once_and_only_goods_affect_units():
    raw = _book(('Продажи', 'Сумма реализации', 100, '001', 4),
                ('Возвраты', 'Возврат выручки', -25, '001', 1),
                ('Вознаграждение Ozon', 'Комиссия за продажу', -10, '001', 4),
                ('Услуги FBO', 'Хранение', -5, '001', None),
                ('Другие услуги', 'Корректировка комиссии', 2, '001', None))
    row, = _run([raw])
    assert (row['sku'], row['sales'], row['qty'], row['amount']) == ('001', 10000, 3, 6200)
    assert all(label in row['detail'] for label in ('Комиссия', 'Хранение', 'Корректировки', 'Возвраты'))


def test_missing_return_qty_and_shared_fee():
    raw = _book(('Продажи', 'Сумма реализации', 100, '001', 4),
                ('Возвраты', 'Возврат выручки', -25, '001', None),
                ('Услуги FBO', 'Хранение', -5, None, None))
    row, = _run([raw])
    assert row['amount'] == 7500 and row['qty'] is None and row['sales'] == 10000
    assert not row['complete'] and any('без SKU' in note for note in row['missing'])


def test_no_sale_or_ambiguous_window():
    raw = _book(('Услуги FBO', 'Хранение', -5, '001', None))
    row, = _run([raw])
    assert row['amount'] == -500 and row['sales'] is row['qty'] is None and not row['complete']
    books = {raw: read_xlsx(raw)}
    assert project({'intake': {'market': 'yandex', 'periods': [PERIOD]}}, books) == []
    assert project({'intake': {'market': 'ozon', 'periods': [PERIOD, '2026-09-01/2026-09-30']}}, books) == []
    assert project({'intake': {'market': 'ozon', 'periods': [PERIOD]}}, {**books, b'copy': books[raw]}) == []

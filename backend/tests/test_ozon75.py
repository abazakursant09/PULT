from test_history203 import read
from test_native_finance_sku_fixtures import book
from tasks.native_finance.ozon75 import project75
from tasks.native_finance.xlsx import read_xlsx


PERIOD = '2026-10-01/2026-10-31'
SALES = [('A-001', 'Продажи', 'Выручка', 100), ('B-002', 'Продажи', 'Выручка', 150)]
RETURNS = [
    ('A-001', 'Возвраты', 'Возврат выручки', -100),
    ('A-001', 'Услуги доставки', 'Обратная логистика', -15),
    ('A-001', 'Другие услуги', 'Компенсация', 30),
    ('A-001', 'Другие услуги', 'Сторно компенсации', -5),
    ('B-002', 'Возвраты', 'Возврат выручки', -150),
    ('B-002', 'Услуги доставки', 'Обратная логистика', -20),
]


def _month(month, end, operations):
    rows = [[f'Период: с 01.{month}.2026 по {end}.{month}.2026'], ['ID магазина', '7100'],
            ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
             'Сумма итого, руб.', 'SKU', 'Номер отправления', 'Количество']]
    for n, (order, group, kind, amount) in enumerate(operations, 1):
        rows.append([month + str(n), f'2026-{month}-{n:02}', group, kind, amount, 42, order, 1])
    return book(rows)


def full75() -> list[bytes]:
    return [_month('09', '30', SALES), _month('10', '31', RETURNS)]


def _run(files, evidence=None):
    view = read('ozon', files)
    if evidence is not None:
        view['returns219'] = evidence
    rows = project75(view, {raw: read_xlsx(raw) for raw in files})
    return sorted(rows, key=lambda row: row['refund'])


def test_admission_and_repeat():
    files = full75()
    view = read('ozon', files)
    assert view['intake']['periods'] == ['2026-09-01/2026-09-30', PERIOD]
    first, second = _run(files)
    assert len(view['returns75']['rows']) == 2
    assert first['key'] != second['key']
    for row in (first, second):
        assert row['sku'] == '42' and row['period'] == PERIOD
        assert row['reason'] is None and row['missing'] and row['refs']
        assert 'A-001' not in row['key'] and 'B-002' not in row['key']
    assert (first['refund'], first['reverse'], first['compensation']) == (10000, 1500, 2500)
    assert (second['refund'], second['reverse'], second['compensation']) == (15000, 2000, None)
    assert _run(files + files) == [first, second]
    assert [r['key'] for r in _run(files[::-1])] == [first['key'], second['key']]


def test_cause_requires_exact_match():
    entry = dict(order='A-001', sku='42', amount=10000, ref='Файл 3, лист 1, строка 6',
                 auto220=dict(status='review', cause='Не подошёл размер', refs=['Лист 1, строка 3']))
    first, second = _run(full75(), [entry])
    assert first['reason'] == 'Не подошёл размер' and not first['missing']
    assert second['reason'] is None
    for changes in [dict(auto220=dict(status='hold', cause='Брак')), dict(amount=9999), dict(sku='43')]:
        assert _run(full75(), [dict(entry, **changes)])[0]['reason'] is None


def test_ambiguous_rows_never_multiplied():
    files = full75()
    extra = [RETURNS[0], RETURNS[-1]]
    row, = _run([files[0], _month('10', '31', RETURNS + extra)])
    assert row['refund'] == 15000 and row['reverse'] is None
    assert not _run([files[1]])

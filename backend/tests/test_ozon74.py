"""Учебные книги в памяти, без файлов продавцов."""
from test_native_finance_sku_fixtures import book
from tasks.native_finance.ozon74 import project74


PERIOD = '2026-08-01/2026-08-31'
SALE = ['S1', '2026-08-25', '42', 'Продажа', None, 2, 70000, 15000]
LATER = [
    ['P1', '2026-09-01', '42', 'Новая цена', None, None, None, 19000],
    ['R1', '2026-09-03', '42', 'Возврат', 'S1', 1, 35000],
    ['D1', '2026-09-04', '42', 'Обратная доставка', 'R1', None, 2500],
    ['A1', '2026-09-05', '42', 'В оборот', 'R1', 1],
    ['C1', '2026-09-06', '42', 'Компенсация', 'R1', None, 5000],
    ['X1', '2026-09-07', '42', 'Сторно', 'C1', None, 1000],
]


def _file(*rows, marker='Учебная сверка ozon74', store='7100'):
    return book([[marker, store, PERIOD],
                 ['ID начисления', 'Дата начисления', 'SKU', 'Тип начисления',
                  'Исходная операция', 'Количество', 'Сумма, коп.', 'Цена закупки, коп.'],
                 *rows])


def full74() -> list[bytes]:
    return [_file(SALE), _file(*LATER)]


def test_full74():
    docs = full74()
    row, = project74(docs)
    assert (row['store'], row['sku'], row['period']) == ('7100', '42', PERIOD)
    assert (row['sold'], row['returned']) == (2, 1)
    assert (row['before'], row['refund'], row['reverse']) == (40000, 35000, 2500)
    assert row['restored'] == 15000 and row['compensation'] == 4000
    assert row['before'] - row['refund'] - row['reverse'] + row['restored'] + row['compensation'] == 21500
    assert not row['missing'] and len(row['refs']) == 7
    assert project74(docs + docs + [_file(LATER[-1])]) == [row]
    reverse, = project74([_file(*reversed(LATER)), docs[0]])
    assert dict(reverse, refs=row['refs']) == row


def test_conflict_and_links():
    for change in [
        [*SALE[:-1], 19000],
        [*LATER[-1][:-1], 2000],
        ['R2', '2026-09-03', '42', 'Возврат', 'нет продажи', 1, 35000],
        ['R2', '2026-09-03', '42', 'Возврат', 'S1', 2, 70000],
        ['X2', '2026-09-08', '42', 'Сторно', 'C1', None, 4001],
        ['A2', '2026-09-06', '42', 'В оборот', 'R1', 1],
        ['D2', '2026-09-06', '42', 'Обратная доставка', 'R1', None, 1.5],
    ]:
        row, = project74(full74() + [_file(change)])
        assert row['missing'] and row['restored'] is None and row['before'] is None
    for files in [[full74()[1]], [_file(SALE[:-1], *LATER)]]:
        row, = project74(files)
        assert row['missing'] and row['restored'] is None


def test_unconfirmed_return_to_stock_is_not_zero():
    row, = project74([_file(SALE, *LATER[:3], *LATER[4:])])
    assert row['missing'] and row['restored'] is None and row['refund'] == 35000
    explicit, = project74([_file(SALE, *LATER[:3], [*LATER[3][:-1], 0], *LATER[4:])])
    assert explicit['restored'] == 0 and not explicit['missing']


def test_two_batches_same_sku_and_scope():
    second = ['S2', '2026-08-29', '42', 'Продажа', None, 1, 35000, 17000]
    row, = project74(full74() + [_file(second)])
    assert row['sold'] == 3 and row['before'] == 58000 and row['restored'] == 15000
    assert not project74([_file(SALE, *LATER, marker='Учебная сверка ozon74!')])
    assert not project74([_file(SALE), _file(*LATER, store='7101')])

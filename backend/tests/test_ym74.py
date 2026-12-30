from tasks.native_finance.ym74 import project74
from test_native_finance_sku_fixtures import book


MARK = 'Учебная сверка ym74'
PERIOD = '2026-05-01/2026-05-31'
HEADER = ['ID магазинов', 'Ваш SKU', 'Период продаж', 'Номер заказа', 'ID транзакции',
          'Тип транзакции', 'ID исходной операции', 'Количество, шт.', 'Сумма транзакции',
          'Расходы до возвратов', 'Себестоимость за шт.', 'Возвращено, шт.']
OPS = [
    ['S', 'Продажа', None, 5, 500, 90, 40, 2],
    ['R', 'Возврат', 'S', 2, 200],
    ['L', 'Обратная логистика', 'R', None, 15],
    ['A', 'Возврат в оборот', 'R', 1],
    ['W', 'Списание', 'R', 1],
    ['C', 'Компенсация', 'R', None, 30],
    ['X', 'Сторно компенсации', 'C', None, 5],
]


def _file(ops, marker=MARK, order='703'):
    return book([[marker], HEADER, *[['910703', 'test-sku', PERIOD, order, *op] for op in ops]])


def full74() -> list[bytes]:
    return [_file(OPS[:1]), _file(OPS[1:])]


def test_partial_return_and_reversal():
    files = full74()
    row, = project74(files)
    assert (row['store'], row['sku'], row['period']) == ('910703', 'test-sku', PERIOD)
    assert not row['missing'] and len(row['refs']) == 7
    assert (row['sold'], row['returned'], row['before']) == (5, 2, 21000)
    assert (row['refund'], row['reverse'], row['restored'], row['compensation']) == (20000, 1500, 4000, 2500)
    assert row['before'] - row['refund'] - row['reverse'] + row['restored'] + row['compensation'] == 6000
    assert project74(files + files + [_file([OPS[1], OPS[-1]])]) == [row]
    assert project74(files[::-1])[0]['compensation'] == 2500


def test_conflicts_and_unlinked():
    for extra in (['R', 'Возврат', 'S', 2, 199], ['X2', 'Сторно компенсации', 'C', None, 26],
                  ['X2', 'Сторно компенсации', 'S', None, 1], ['A2', 'Возврат в оборот', 'R', 1],
                  ['L2', 'Обратная логистика', 'R', None, '0,001']):
        row, = project74(full74() + [_file([extra])])
        assert row['missing'] and row['before'] is None
    row, = project74([_file(OPS[:1]), _file(OPS[1:], order='704')])
    assert row['missing'] and row['restored'] is None


def test_unproven_is_not_zero():
    assert project74([_file(OPS, MARK + ' ')]) == []
    row, = project74([_file(OPS[:2])])
    assert row['missing'] and row['restored'] is row['reverse'] is row['compensation'] is None
    assert row['refund'] == 20000
    row, = project74([_file(OPS[:3] + [['W', 'Списание', 'R', 2], ['C', 'Компенсация', 'R', None, 0]])])
    assert not row['missing'] and row['restored'] == row['compensation'] == 0

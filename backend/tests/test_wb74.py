from test_history203 import book, financial
from tasks.native_finance.wb74 import HEADER, project74
from tasks.native_finance.xlsx import read_xlsx


def _events():
    # Original proceeds after WB charges: 3 x 900 RUB. Unit cost: 400 RUB.
    return [
        ['101', None, 'Продажа', '2024-02-13', 3, 2700, 400, 1],
        ['102', '101', 'Возврат', '2024-02-20', 1, 900, None, None, 2],
        ['103', '102', 'Обратная логистика', '2024-02-21', 1, 75],
        ['104', '102', 'Возвращено в оборот', '2024-02-22', 1],
        ['105', '102', 'Компенсация', '2024-02-23', None, 100],
        ['106', '105', 'Сторно компенсации', '2024-02-24', None, 25],
    ]


def _file(events):
    scope = ['7100', '321', '2024-02-12/2024-02-18', 'Учебная-1', 'S-101']
    return book([['Учебная сверка wb74'], list(HEADER), *[scope + e for e in events]])


def full74() -> list[bytes]:
    return [_file(_events())]


def test_full74():
    files = full74()
    row, = project74(files)
    summary, = read_xlsx(financial('wildberries')[-2])
    data = dict(summary.rows)[2]
    assert row['store'] == str(data[6]) == '7100'
    assert row['period'] == f'{data[3]}/{data[4]}' == '2024-02-12/2024-02-18'
    assert (row['sku'], row['sold'], row['returned']) == ('321', 3, 1)
    assert not row['missing'] and len(row['refs']) == 6
    assert [row[k] for k in ('before', 'refund', 'reverse', 'restored', 'compensation')] == [
        150000, 90000, 7500, 40000, 7500]
    assert row['before']-row['refund']-row['reverse']+row['restored']+row['compensation'] == 100000
    assert project74(financial('wildberries')) == []
    assert project74(files + files + [_file(_events()[1:])]) == [row]


def test_conflict_and_wrong_parent():
    events = _events()
    events[2][5] = 76
    conflict, = project74(full74() + [_file(events)])
    assert conflict['missing'] and conflict['reverse'] is None
    events[5][1] = '102'
    broken, = project74([_file(events)])
    assert broken['missing'] and broken['compensation'] is None


def test_missing_is_not_zero():
    for index, field in [(1, 'refund'), (2, 'reverse'), (3, 'restored'), (5, 'compensation')]:
        events = _events()
        events.pop(index)
        row, = project74([_file(events)])
        assert row['missing'] and row[field] is None
    events = _events()
    events[3][2] = 'Не в обороте'
    row, = project74([_file(events)])
    assert row['restored'] == 0 and not row['missing']


def test_original_cost_and_batch():
    events = _events()
    events[0][6] = 333
    row, = project74([_file(events[::-1])])
    assert row['restored'] == 33300 and row['before'] == 170100
    events[0][6] = None
    row, = project74([_file(events)])
    assert row['restored'] is None and row['before'] is None and row['missing']

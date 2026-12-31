"""Synthetic model only; no seller workbook is read."""
from dataclasses import replace

import pytest

from tasks.native_finance.wb202 import parse, parse_history
from tasks.native_finance.xlsx import ReportError, read_xlsx
from test_native_finance_sku_fixtures import book


def _rows():
    return [['ID магазина', '7100'], ['Дата', '2024-02-18'],
            ['Артикул WB', 'Склад', 'Остаток'],
            [321, 'Коледино', 12], [321, 'Казань', 0]]


def sample():
    return book(_rows())


def test_snapshot():
    rows = parse(read_xlsx(sample()), '7100')
    assert rows[0] == dict(sku='321', warehouse='Коледино', date='2024-02-18',
                           available=12, reserved=None, incoming=None,
                           ref='WB · лист 1, строка 4')
    assert len(rows) == 2 and rows[1]['warehouse'] == 'Казань' and rows[1]['available'] == 0


def test_unrelated_sheet():
    assert parse(read_xlsx(book([['Артикул WB', 'Склад', 'Продажи'], [321, 'Казань', 1]])), '7100') is None


@pytest.mark.parametrize('pos,value', [
    ((0, 1), '7101'), ((0, 1), None), ((1, 1), None), ((1, 1), '31.02.2024'),
    ((4, 1), ' коледино '), ((3, 2), -1), ((3, 2), 1.5), ((3, 2), None),
])
def test_bad_row(pos, value):
    data = _rows()
    data[pos[0]][pos[1]] = value
    with pytest.raises(ReportError):
        parse(read_xlsx(book(data)), '7100')


def test_reviewed_store_and_conflicts():
    sheet, = read_xlsx(sample())
    with pytest.raises(ReportError):
        parse((replace(sheet, reviewed_shop='7101'),), '7100')
    other = _rows()[1:-1]
    other[0][1] = '19.02.2024'
    other[-1][1] = 'Подольск'
    reviewed = replace(read_xlsx(book(other))[0], reviewed_shop='7100')
    assert parse((reviewed,), '7100')[0]['date'] == '2024-02-19'
    with pytest.raises(ReportError):
        parse((sheet, reviewed), '7100')
    with pytest.raises(ReportError):
        parse((sheet, sheet), '7100')


def test_history_preserves_dates_and_sheet_coordinates():
    newer = _rows()
    newer[1][1] = '19.02.2024'
    newer[3][2] = 7
    unrelated = read_xlsx(book([['Артикул WB', 'Продажи'], [321, 1]]))
    assert parse_history(unrelated, '7100') is None
    sheets = read_xlsx(book(newer)) + unrelated + read_xlsx(sample())
    rows = parse_history(sheets, '7100')
    assert [(r['date'], r['available']) for r in rows] == [
        ('2024-02-19', 7), ('2024-02-19', 0),
        ('2024-02-18', 12), ('2024-02-18', 0),
    ]
    assert rows[2]['ref'] == 'WB · лист 3, строка 4'
    with pytest.raises(ReportError):
        parse(sheets, '7100')


@pytest.mark.parametrize('problem', ['duplicate', 'shop', 'missing_date', 'missing_shop', 'review'])
def test_history_never_borrows_metadata_or_merges_duplicates(problem):
    data = _rows()
    data[1][1] = '2024-02-19'
    if problem == 'duplicate':
        data[1][1] = '18.02.2024'
        data[3] = [321, ' коледино ', 99]
    elif problem == 'shop':
        data[0][1] = '7101'
    elif problem == 'missing_date':
        del data[1]
    elif problem == 'missing_shop':
        del data[0]
    sheet, = read_xlsx(book(data))
    if problem == 'review':
        sheet = replace(sheet, reviewed_shop='7101')
    with pytest.raises(ReportError):
        parse_history(read_xlsx(sample()) + (sheet,), '7100')


@pytest.mark.parametrize('reader', [parse, parse_history])
def test_information_columns_do_not_fill_missing_facts(reader):
    data = [['Артикул WB', 'Описание', 'Склад', 'Остаток', 'Дата', 'ID магазина'],
            [321, 'А', 'Коледино', 12, '2024-02-18', '7100'],
            [None, 'Примечание'],
            [321, 'Б', 'Казань', 0, '18.02.2024', '7100']]
    rows = reader(read_xlsx(book(data)), '7100')
    assert [r['available'] for r in rows] == [12, 0]
    assert rows[1]['ref'] == 'WB · лист 1, строка 4'
    for col, value in [(3, None), (4, '2024-02-19'), (5, '7101')]:
        bad = [row[:] for row in data]
        bad[-1][col] = value
        with pytest.raises(ReportError):
            reader(read_xlsx(book(bad)), '7100')
    data[0][1] = 'Остаток'
    with pytest.raises(ReportError):
        reader(read_xlsx(book(data)), '7100')

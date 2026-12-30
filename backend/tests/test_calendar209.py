from datetime import date

import pytest

from tasks.native_finance.calendar209 import calendar
from tasks.native_finance.coverage208 import coverage


START, MID, END = '2024-02-28', '2024-02-29', '2024-03-01'


def _rows():
    return [dict(sku='A', warehouse=name, date=day, available=int(day != MID and name == 'Юг'))
            for day in (START, MID, END) for name in ('Север', 'Юг')]


def test_complete_and_scoped():
    rows = _rows()
    rows += [dict(rows[0], sku='B', warehouse='Запад'),
             dict(rows[0], date='2024-02-27', warehouse='Запад')]
    result = calendar(rows[::-1], date.fromisoformat(START), END, 'A')
    assert result == dict(availableDays=2, missing=[], absent=[MID])
    assert result['availableDays'] == coverage(rows, START, END, 'A')


def test_partial_is_not_absent():
    rows = _rows()
    assert calendar(rows[1:4], START, END, 'A') == dict(
        availableDays=None, missing=[START, END], absent=[MID])
    assert calendar([], START, END, 'A')['missing'] == [START, MID, END]
    assert calendar(rows[:2] + rows[3:], START, END, 'A')['absent'] == []


@pytest.mark.parametrize('units', [0, 7])
def test_duplicate_or_conflict(units):
    rows = _rows()
    rows.append(dict(rows[2], warehouse=' север ', available=units))
    assert calendar(rows, START, END, 'A') == dict(availableDays=None, missing=[MID], absent=[])


def test_invalid_snapshot_and_bounds():
    rows = _rows()
    rows[2]['available'] = False
    assert calendar(rows, START, END, 'A')['missing'] == [MID]
    assert len(calendar([], '2024-01-01', '2024-12-31', 'A')['missing']) == 366
    for start, end in [(END, START), ('2024-01-01', '2025-01-01'), ('2024-02-30', END)]:
        assert calendar(rows, start, end, 'A') == dict(availableDays=None, missing=[], absent=[])

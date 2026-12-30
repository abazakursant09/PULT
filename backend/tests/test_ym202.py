"""Synthetic model only: no claim that these are verified Market stock exports."""
import pytest

from test_native_finance_sku_fixtures import book
from tasks.native_finance.xlsx import ReportError, read_xlsx
from tasks.native_finance.ym202 import parse, parse_history


def _rows():
    return [
        ['Остатки на складах'],
        ['Дата остатков', '2026-05-31'],
        ['ID магазинов', 'Ваш SKU', 'Склад', 'Доступно для продажи', 'В резерве', 'В пути'],
        ['910703', 'test-sku', 'Север', 3, 1, 2],
        ['910703', 'test-sku', 'Юг', 0, None, None],
    ]


def sample() -> bytes:
    return book(_rows())


def test_model():
    rows = parse(read_xlsx(sample()), '910703')
    assert rows == [
        dict(sku='test-sku', warehouse='Север', date='2026-05-31', available=3,
             reserved=1, incoming=2, ref='лист 1, строка 4'),
        dict(sku='test-sku', warehouse='Юг', date='2026-05-31', available=0,
             reserved=None, incoming=None, ref='лист 1, строка 5'),
    ]


def test_no_optional_columns():
    rows = [r[:4] for r in _rows()]
    rows[1][1] = '31.05.2026'
    first = parse(read_xlsx(book(rows)), '910703')[0]
    assert first['date'] == '2026-05-31'
    assert first['reserved'] is first['incoming'] is None


def test_not_stock():
    assert parse(read_xlsx(book([['ID магазинов', 'Ваш SKU', 'Склад', 'Цена продажи (за шт.)'],
                                 ['910703', 'test-sku', 'Север', 500]])), '910703') is None


@pytest.mark.parametrize('row,col,value', [
    (1, 1, None), (1, 1, '2026-02-30'), (2, 0, 'Кабинет'), (2, 5, 'В резерве'),
    (3, 0, None), (4, 0, '910704'), (3, 1, None), (3, 2, None), (3, 3, None),
    (3, 3, -1), (3, 4, '0.5'), (3, 5, 'много'), (4, 2, 'Север'),
])
def test_unproven_or_conflicting(row, col, value):
    data = _rows()
    data[row][col] = value
    with pytest.raises(ReportError):
        parse(read_xlsx(book(data)), '910703')


def test_across_sheets():
    first = read_xlsx(sample())
    other = _rows()[:-1]
    other[-1][2] = 'Запад'
    assert parse(first + read_xlsx(book(other)), '910703')[-1]['ref'] == 'лист 2, строка 4'
    other[1][1] = '2026-06-01'
    with pytest.raises(ReportError):
        parse(first + read_xlsx(book(other)), '910703')
    with pytest.raises(ReportError):
        parse(first + first, '910703')


def test_history_preserves_original_refs_and_keeps_dates_distinct():
    later = _rows()
    later[1][1] = '01.06.2026'
    later[3][3] = 8
    sheets = read_xlsx(book(later, _rows()))
    assert [(r['date'], r['available'], r['ref']) for r in parse_history(sheets, '910703')] == [
        ('2026-05-31', 3, 'лист 2, строка 4'),
        ('2026-05-31', 0, 'лист 2, строка 5'),
        ('2026-06-01', 8, 'лист 1, строка 4'),
        ('2026-06-01', 0, 'лист 1, строка 5'),
    ]
    with pytest.raises(ReportError):
        parse(sheets, '910703')


def test_history_conflicts_even_on_non_adjacent_sheets():
    later = _rows()
    later[1][1] = '2026-06-01'
    with pytest.raises(ReportError):
        parse_history(read_xlsx(book(_rows(), later, _rows())), '910703')
    later[3][0] = '910704'
    with pytest.raises(ReportError):
        parse_history(read_xlsx(book(_rows(), later)), '910703')


@pytest.mark.parametrize('reader', [parse, parse_history])
def test_ignore_information_but_not_ambiguous_snapshot_fields(reader):
    rows = _rows()
    for row, value in zip(rows[2:], ['Цена продажи (за шт.)', 500, 300], strict=True):
        row.insert(3, value)
    expected = reader(read_xlsx(sample()), '910703')
    assert reader(read_xlsx(book(rows)), '910703') == expected
    rows[2][3] = 'Доступно для продажи'
    with pytest.raises(ReportError):
        reader(read_xlsx(book(rows)), '910703')
    rows[2][3] = 'Дата остатков'
    rows[3][3] = rows[4][3] = '31.05.2026'
    assert reader(read_xlsx(book(rows)), '910703') == expected
    rows[4][3] = '2026-06-01'
    with pytest.raises(ReportError):
        reader(read_xlsx(book(rows)), '910703')


def test_history_requires_each_snapshot_date():
    assert parse_history(read_xlsx(book([['Ваш SKU', 'Цена продажи (за шт.)']])), '910703') is None
    other = _rows()
    del other[1]
    with pytest.raises(ReportError):
        parse_history(read_xlsx(book(_rows(), other)), '910703')

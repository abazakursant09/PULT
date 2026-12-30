import pytest

from tasks.native_finance.native_intake import _expected_windows, _prepared_book, _ozon_windows
from tasks.native_finance.xlsx import ReportError, read_xlsx
from test_forms224 import _ozon, _table, book, wb81, ym81


def prepare(market, *tabs):
    store = '910703' if market == 'yandex' else '7100'
    return _prepared_book(market, store, book(*tabs), (), None)[0]


@pytest.mark.parametrize('market,make,index', [
    ('ozon', _ozon, 2), ('wildberries', wb81, 0), ('yandex', ym81, 3)])
def test_conflicts(market, make, index):
    rows = _table(make()[0])
    header = rows[index]
    with pytest.raises(ReportError, match='несколько'):
        prepare(market, rows + [header[:-1]])
    with pytest.raises(ReportError, match='повторы'):
        prepare(market, rows[:index] + [header + [header[0]]] + rows[index+1:])
    with pytest.raises(ReportError, match='повторяется'):
        prepare(market, rows, rows)
    with pytest.raises(ReportError, match='другой площадке'):
        prepare(market, rows, _table((_ozon if market != 'ozon' else wb81)()[0]))


def test_distinct_financial_tabs():
    a, b = map(_table, _ozon())
    b[2][0] = '\ufeff  ID  начисления '
    sheets = prepare('ozon', a, b)
    assert sheets[1].rows == read_xlsx(_ozon()[1])[0].rows
    assert _ozon_windows([(book(a, b), sheets)], '7100', ()) == {
        '2026-07-01/2026-07-31', '2026-08-01/2026-08-31'}
    assert len(prepare('wildberries', *map(_table, wb81()[:2]))) == 2


def test_duplicate_window():
    p = '2024-07-01/2024-07-31'
    with pytest.raises(ReportError, match='дважды'):
        _expected_windows(p + ',' + p, 'ozon')

import pytest

from tasks.native_finance.forms219 import recognize
from tasks.native_finance.xlsx import ReportError, read_xlsx
from test_forms224 import _ozon, _table, book, read, wb81, ym81
from test_forms349 import prepare


def rotated(raw):
    rows = _table(raw)
    start = recognize(raw).header_row - 1
    width = len(rows[start])
    rows[start] = ['\ufeff\t' + s.replace(' ', '\n\xa0\t') + '\u202f' for s in rows[start]]
    for i in range(start, len(rows)):
        row = rows[i] + [None] * (width - len(rows[i]))
        rows[i] = row[1:] + row[:1]
    return rows


@pytest.mark.parametrize('market,make', [('wildberries', wb81), ('yandex', ym81), ('ozon', _ozon)])
def test_whole_columns(market, make):
    clean = make()
    noisy = [book(rotated(raw)) for raw in clean]
    for raw, changed in zip(clean, noisy, strict=True):
        result = recognize(changed)
        assert result.market == market and result.original == changed
        assert result.rows == tuple(read_xlsx(raw)[0].rows)
    assert read(market, noisy)['native81'] == read(market, clean)['native81']


def test_ambiguous():
    raw = _ozon()[0]
    rows = rotated(raw)
    for header in [rows[2]+[' SKU '], rows[2]+[rows[2][0]], [None]+rows[2]]:
        invalid = rows[:2]+[header]+rows[3:]
        assert recognize(book(invalid)) is None
        with pytest.raises(ReportError):
            prepare('ozon', invalid)
    with pytest.raises(ReportError, match='несколько'):
        prepare('ozon', rows + [_table(raw)[2]])
    with pytest.raises(ReportError, match='повторяется'):
        prepare('ozon', _table(raw), rows)
    with pytest.raises(ReportError, match='другой площадке'):
        prepare('wildberries', rows)


def test_header_only_shift():
    rows = _table(_ozon()[0])
    rows[2].reverse()
    assert recognize(book(rows)) is None
    with pytest.raises(ReportError, match='Дата начисления'):
        prepare('ozon', rows)

from decimal import Decimal

import pytest

from tasks.native_finance.forms219 import prepare, recognize
from tasks.native_finance.xlsx import ReportError, read_xlsx
from test_mass85 import book, full85


@pytest.fixture(scope='module')
def forms():
    result = {}
    for market, indices in [('ozon', [0]), ('wildberries', [0, 1]), ('yandex', [0, 1, 4])]:
        files = full85(market)
        for index in indices:
            form = recognize(files[index])
            assert form.market == market
            result[form.shape] = form
    return result


def sample(form):
    return [[str(cells[i]) if isinstance(cells.get(i), Decimal) else cells.get(i)
             for i in range(1, max(cells)+1)]
            for _, cells in form.rows[:form.header_row+1]]


def rejected(market, raw):
    assert recognize(raw) is None
    with pytest.raises(ReportError):
        prepare(market, raw, read_xlsx(raw))


@pytest.mark.parametrize('shape,col', [('summary', 13), ('detail', 10), ('payments', 3),
                                       ('orders', 7), ('services', 4), ('accruals', 5)])
def test_amount_and_duplicate(forms, shape, col):
    form = forms[shape]
    rows = sample(form)
    header = rows[-2]
    header[0] = '  ' + header[0].upper().replace('Ё', 'Е') + '  '
    assert recognize(book(rows)).shape == shape
    header.append(header[0].lower())
    rejected(form.market, book(rows))
    header.pop()
    rows[-1][col-1] = None
    rejected(form.market, book(rows))
    header.pop(col-1)
    rejected(form.market, book(rows))


def test_foreign_sheet(forms):
    ozon = sample(forms['accruals'])
    ym = sample(forms['services'])
    rejected('ozon', book(ozon, ym))
    ym[-2].pop()
    rejected('ozon', book(ozon, ym))


def test_zero_and_permutation(forms):
    rows = sample(forms['accruals'])
    rows[-1][4] = 0
    for row in rows[-2:]:
        row.reverse()
    assert recognize(book(rows)).rows[-1][1][5] == 0

"""Synthetic XLSX through the configured intake reader, not just header recognition."""
from decimal import Decimal

import pytest

from tasks.native_finance.xlsx import ReportError
from test_mass83 import _table
from test_mass85 import book, full85
from test_mass87 import full87
from test_selfservice import read


# Physical header rows in full85, in workbook order. Stock books stay intact.
FORMS = {'wildberries': (1, 1, 1, 1), 'ozon': (3, 3), 'yandex': (4, 2, 4, 2, 4, 4)}
AMOUNT = {'wildberries': 'Итого к оплате', 'ozon': 'Сумма итого, руб.', 'yandex': 'Сумма транзакции'}


@pytest.fixture(scope='module', params=FORMS)
def bundle(request):
    market = request.param
    return market, full85(market)


def table(raw):
    return [[str(v) if isinstance(v, Decimal) else v for v in row] for row in _table(raw)]


def reordered(raw, header):
    rows = table(raw)
    for row in rows[header-1:]:
        row.reverse()
    return book(rows)


def facts(view):
    fields = ('period', 'sku', 'qty', 'sales', 'net', 'commission', 'logistics', 'ads', 'refunds', 'stock')
    rows = view['native81']
    assert all(r['net'] is not None and r['refs'] for r in rows)
    assert len({(r['period'], r['sku']) for r in rows}) == len(rows)
    return sorted(tuple(r.get(k) for k in fields) for r in rows)


def test_replacement_and_duplicate_copy(bundle):
    market, original = bundle
    expected = read(market, original)
    headers = FORMS[market]
    replacement = [reordered(original[i], h) for i, h in enumerate(headers)]
    assert all(raw != original[i] for i, raw in enumerate(replacement))
    actual = read(market, replacement + original[len(headers):] + [replacement[0]])
    periods = ['2026-07-01/2026-07-31', '2026-08-01/2026-08-31']
    assert actual['intake']['periods'] == expected['intake']['periods'] == periods
    assert len(actual['native81']) == (800 if market == 'ozon' else 600)
    assert facts(actual) == facts(expected)


@pytest.mark.parametrize('failure', ['duplicate', 'missing'])
def test_incomplete_replacement_rejected(bundle, failure):
    market, original = bundle
    rows = table(original[0])
    h = FORMS[market][0]
    amount = AMOUNT[market]
    col = rows[h-1].index(amount)
    if failure == 'duplicate':
        rows[h-1].append('  '+amount.upper().replace(' ', '\u00a0')+' ')
    else:
        assert rows[h][col] is not None
        rows[h][col] = None
    with pytest.raises(ReportError):
        read(market, [book(rows), *original[1:]])


def test_missing_store_evidence(bundle):
    market, original = bundle
    rows = table(original[0])
    h = FORMS[market][0]
    if market == 'ozon':
        assert rows[1][:2] == ['ID магазина', '7100']
        rows[1][1] = None
    else:
        label = 'ID магазинов' if market == 'yandex' else 'ID магазина'
        col = rows[h-1].index(label)
        for row in rows[h:]:
            row[col] = None
    with pytest.raises(ReportError):
        read(market, [book(rows), *original[1:]])


def test_replacement_window_ozon():
    view = read('ozon', full87('ozon', following=True))
    assert view['intake']['periods'] == ['2026-08-01/2026-08-31', '2026-09-01/2026-09-30']
    assert len(facts(view)) == 800
    september = [r for r in view['native81'] if r['period'].startswith('2026-09')]
    assert len(september) == 400
    assert sum(r['net'] for r in september) == 141252000

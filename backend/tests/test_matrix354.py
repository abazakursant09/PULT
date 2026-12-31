"""Synthetic XLSX admission matrix; no registry, browser or external shop."""
import pytest

from tasks.native_finance.forms219 import recognize
from tasks.native_finance.native_intake import build_intake_preview
from tasks.native_finance.xlsx import ReportError
from test_forms224 import _ozon, _table, book, wb81, ym81


@pytest.fixture(params=['ozon', 'wildberries', 'yandex'])
def case(request):
    market = request.param
    make, store, shapes = {
        'ozon': (_ozon, '7100', ['accruals'] * 2),
        'wildberries': (wb81, '7100', ['summary', 'detail'] * 2),
        'yandex': (ym81, '910703', ['payments', 'orders'] * 2 + ['services'] * 2),
    }[market]
    return market, store, make(), shapes


def test_admitted_and_replayed(case):
    market, store, files, shapes = case
    forms = [recognize(raw) for raw in files]
    assert [(f.market, f.shape) for f in forms] == [(market, s) for s in shapes]
    view = build_intake_preview(market, store, files, 'auto')
    periods = view['intake']['periods']
    rows = view['native81']
    assert len(periods) == len(rows) == 2
    assert [r['period'] for r in rows] == periods
    assert all(r['refs'] and r['net'] is not None for r in rows)
    if market == 'yandex':
        assert all(r['qty'] is None and r['sales'] is None for r in rows)
    else:
        assert all(r['qty'] > 0 and r['sales'] > 0 for r in rows)
    replay = build_intake_preview(market, store, files + [files[0]], ','.join(periods))
    assert replay['native81'] == rows
    assert replay['intake']['files'] == len(files)
    with pytest.raises(ReportError, match='дважды'):
        build_intake_preview(market, store, files, ','.join([periods[0]] * 2))


def test_each_shape_refused_on_conflict(case):
    market, store, files, shapes = case
    other = 'ozon' if market != 'ozon' else 'wildberries'
    for shape in set(shapes):
        raw = files[shapes.index(shape)]
        rows = _table(raw)
        header = rows[recognize(raw).header_row - 1]
        with pytest.raises(ReportError, match='другой площадке'):
            build_intake_preview(other, store, [raw], 'auto')
        with pytest.raises(ReportError, match='несколько'):
            build_intake_preview(market, store, [book(rows + [header])], 'auto')
        with pytest.raises(ReportError, match='повторяется'):
            build_intake_preview(market, store, [book(rows, rows)], 'auto')


def test_nonfinancial_workbook(case):
    market, store, _, _ = case
    raw = book([['SKU', 'Комментарий'], ['001', 'Пример']])
    assert recognize(raw) is None
    with pytest.raises(ReportError):
        build_intake_preview(market, store, [raw], 'auto')

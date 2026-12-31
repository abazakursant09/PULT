"""Independent local previews: replace complete XLSX sets, never append revisions."""
import pytest

from tasks.native_finance.forms219 import recognize
from tasks.native_finance.native_intake import build_intake_preview, IntakePeriodError
from tasks.native_finance.xlsx import ReportError
from test_forms224 import _ozon, _table, book, wb81, ym81


@pytest.mark.parametrize('market,make,store,old,new', [
    ('ozon', _ozon, '7100', '100001', 100002),
    ('wildberries', wb81, '7100', '321', 322),
    ('yandex', ym81, '910703', 'test-sku', 'next-sku'),
])
def test_replace_set(market, make, store, old, new):
    files = make()
    initial = build_intake_preview(market, store, files, 'auto')
    periods = ','.join(initial['intake']['periods'])
    assert {r['sku'] for r in initial['native81']} == {old}
    changed = []
    for raw in files:
        table = _table(raw)
        form = recognize(raw)
        header = table[form.header_row-1]
        sku = header.index({'ozon': 'SKU', 'wildberries': 'Код номенклатуры',
                            'yandex': 'Ваш SKU'}[market]) if form.shape != 'summary' else None
        for row in table[form.header_row:]:
            if sku is not None and sku < len(row) and str(row[sku]) == old:
                row[sku] = new
        changed.append(book(table))
        assert recognize(changed[-1]).shape == form.shape
        header.append('Лишнее поле')
        assert recognize(book(table)) is None

    with pytest.raises(IntakePeriodError) as error:
        build_intake_preview(market, store, changed, '2023-01-01/2023-01-31')
    assert error.value.reason == 'intake_period_mismatch'
    foreign = (wb81 if market == 'ozon' else _ozon)()[0]
    with pytest.raises(ReportError, match='другой площадке'):
        build_intake_preview(market, store, changed + [foreign], periods)
    result = build_intake_preview(market, store, changed, periods)
    rows = result['native81']
    assert rows == [dict(r, sku=str(new)) for r in initial['native81']]
    replay = build_intake_preview(market, store, changed + [changed[-1]], 'auto')
    assert replay['native81'] == rows and replay['intake']['files'] == len(files)
    missing = ['barcode', 'pack', 'stock']
    if market == 'ozon':
        missing += ['ads', 'refunds', 'commission', 'storage', 'other']
    else:
        missing += ['name']
    if market == 'yandex':
        missing += ['qty', 'sales']
    assert all(r[k] is None for r in rows for k in missing)


def test_same_sku_corrected_amount():
    july, august = _ozon()
    rows = _table(august)
    rows[3][4] = 207
    corrected = book(rows)
    def preview(*books):
        return build_intake_preview('ozon', '7100', [july, *books], 'auto')['native81']
    previous = preview(august)
    current = preview(corrected)
    assert previous[1]['net'] == 19000
    assert current == [previous[0], dict(previous[1], sales=20700, net=19700)]
    assert preview(corrected, corrected) == current

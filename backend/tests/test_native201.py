"""Native forms only: no extra columns or invented conversion metrics."""
import pytest

from tasks.native_finance.native201 import project
from tasks.native_finance.xlsx import read_xlsx
from test_economy12 import wb_case, ym_case
from test_owner_pulse import reports
from test_selfservice import read


def snapshot(market, files):
    view = read(market, files)
    view.pop('intake', None)  # added after the insight hooks
    books = {raw: read_xlsx(raw) for raw in files}
    store = '910703' if market == 'yandex' else '7100'
    return books, view, lambda: project(market, store, books, view)


@pytest.mark.parametrize('market,build,sku', [
    ('wildberries', wb_case, '321'),
    ('yandex', ym_case, 'test-sku'),
])
def test_native_delivery(market, build, sku):
    files = build()
    _, view, run = snapshot(market, files + [files[0]])
    result = run()
    text = ' '.join(result['lines'])
    assert result['status'] == 'ok' and f'SKU {sku}' in text
    assert 'за операцию' in text and view['skuLogistics']['period'] in text
    row = view['skuLogistics']['rows'][0]
    assert row['refs'][0] in result['refs'] and row['action'] in text
    if market == 'yandex':
        assert '70,00 ₽ за 1 оп.' in text
    row.pop('operations')
    assert 'за операцию' not in ' '.join(run()['lines'])


@pytest.mark.parametrize('market,values', [
    ('ozon', ('25,00', '29,00', '+4,00')),
    ('yandex', ('15,00', '18,00', '+3,00')),
])
def test_native_ads(market, values):
    files, _ = reports(market)
    _, view, run = snapshot(market, files[::-1])
    result = run()
    text = ' '.join(result['lines'])
    assert result['status'] == 'ok' and all(v in text for v in values)
    assert 'Сверьте' in text and 'CPA' not in text and len(result['refs']) >= 2
    for row in (view.get('adReview') or {}).get('rows', []):
        row['refs'] = []
    ((view.get('comparison') or {}).get('ads') or {}).pop('refs', None)
    assert 'Реклама после зачислений' not in ' '.join(run()['lines'])
    (view.get('comparison') or {}).pop('deliveryRefs', None)
    assert run()['status'] == 'hold'


def test_unbound_snapshot_never_reuses_previous_result():
    books, _, run = snapshot('yandex', ym_case())
    assert run()['status'] == 'ok'
    books.clear()
    result = run()
    assert result['status'] == 'hold' and not result['refs'] and result['lines']

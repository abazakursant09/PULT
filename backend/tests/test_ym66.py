from test_history203 import financial, read, ym_case
from tasks.native_finance.xlsx import read_xlsx
from tasks.native_finance.ym66 import project


def books(files):
    return {raw: read_xlsx(raw) for raw in files}


def test_payment_and_compensation_once():
    files = financial('yandex')
    view = read('yandex', files)
    row, = project(view, books(files))
    assert row['sku'] == 'test-sku' and row['period'] == '2026-05'
    assert row['amount'] == 8900 + 400 - 100 - 7000 - 500
    assert row['sales'] is row['qty'] is None and not row['complete']
    assert row['missing'] and 'сторно' in row['detail']
    assert any('строка' in ref for ref in row['refs'])
    assert project(view, books(files[::-1] + files)) == [row]


def test_wrong_order_not_charged_to_sku():
    files = ym_case(other=True)
    row, = project(read('yandex', files), books(files))
    assert not row['complete'] and row['amount'] == 2200
    assert 'Размещение и комиссия' in row['missing']


def test_stale_or_mixed_evidence():
    files = financial('yandex')
    view = read('yandex', files)
    assert not project(view, {})
    assert not project(view, books(ym_case(other=True)))
    assert not project(view, books(files[:3] + files[4:]))
    assert not project(dict(view, intake={'market': 'ozon'}), books(files))
    assert not project(dict(view, intake={'periods': ['2026-06-01/2026-06-30']}), books(files))

from test_history203 import financial, read
from test_standalone10 import _event, _pay, ym_services
from tasks.native_finance.xlsx import read_xlsx
from tasks.native_finance.ym81 import project81


def full81() -> list[bytes]:
    files = financial('yandex')
    april = '2026-04-30'
    files[0] = _pay([
        _event('501', '123.50', '701', 'test-sku', '801', april, day=april),
        _event('502', '123.50', '702', 'test-sku', '802', april, day=april),
    ], 247, month='2026-04')
    files[4] = ym_services('2026-04', april, [
        ('Доставка', 50, '701', 'test-sku'), ('Доставка', 30, '702', 'test-sku'),
        ('Размещение товаров', 40, '701', 'test-sku'), ('Буст продаж', 21, '702', 'test-sku'),
    ])
    return files


def test_full81():
    files = full81()
    view = read('yandex', files)
    rows = view['native81']
    assert [r['period'] for r in rows] == ['2026-04-01/2026-04-30', '2026-05-01/2026-05-31']
    assert [r['net'] for r in rows] == [24700 - 8000 - 4000 - 2100, 8900 + 400 - 100 - 7500]
    assert [r['logistics'] for r in rows] == [8000, 7000]
    assert rows[0]['ads'] == 2100
    for r in rows:
        assert r['sku'] == 'test-sku' and r['missing'] and r['refunds'] == 0
        assert all(r[k] is None for k in ('qty', 'sales', 'barcode', 'pack', 'name', 'stock'))
    assert 'Файл 5, лист 1, строка 8' in rows[0]['refs']
    assert 'Файл 3, лист 1, строка 7' in rows[1]['refs']
    assert read('yandex', files + [files[2]])['native81'] == rows


def test_positions_and_incomplete():
    files = full81()
    books = {raw: read_xlsx(raw) for raw in files}
    view = read('yandex', files)
    shifted = dict(view, positions75={i: i + 10 for i in range(1, 7)})
    assert 'Файл 15, лист 1, строка 8' in project81(shifted, books)[0]['refs']
    assert not project81(dict(view, intake=dict(view['intake'], market='ozon')), books)
    partial = read('yandex', financial('yandex'))['native81']
    assert partial[0]['net'] is None and partial[0]['missing'] and partial[1]['net'] == 1700

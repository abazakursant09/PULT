from test_history203 import financial, read, book
from tasks.native_finance.xlsx import read_xlsx


def _case(price='46.00', sold='2', returned='0'):
    files = financial('yandex')
    sheet, = read_xlsx(files[3])
    meta, header, row = [list(r.values()) for _, r in sheet.rows]
    row[3:5] = [price, '2']
    files[3] = book([meta, header + ['Выкуплено, шт.', 'Возвращено, шт.'],
                     row + [sold, returned]])
    return files


def full73() -> list[bytes]:
    return _case()


def test_full_upload():
    files = full73()
    view = read('yandex', files)
    item, = view['items66']
    assert item['complete'] and not item['missing'], (item, view['itemAudit'])
    assert (item['sku'], item['period']) == ('test-sku', '2026-05-01/2026-05-31')
    assert (item['qty'], item['sales']) == (2, 9200)
    assert item['amount'] == 8900 + 400 - 100 - 7000 - 500 == 1700
    assert item['amount'] - 500 * item['qty'] == 700
    assert any('По заказам' in ref and 'строка 3' in ref for ref in item['refs'])
    assert read('yandex', files[::-1] + [files[3]])['items66'] == [item]


def test_partial_upload():
    for files in (financial('yandex'), _case('46.01'), _case(sold='1'), _case(returned='1'),
                  _case(sold='2.5')):
        item, = read('yandex', files)['items66']
        assert not item['complete'] and item['missing']
        assert item['sales'] is item['qty'] is None
        assert item['amount'] == 1700

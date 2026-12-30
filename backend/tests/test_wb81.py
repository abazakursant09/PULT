from test_history203 import financial, read
from test_wb73 import full73
from tasks.native_finance.wb81 import project81
from tasks.native_finance.xlsx import read_xlsx


def full81() -> list[bytes]:
    # Two regular WB summaries with their corresponding realization details.
    return full73()


def _rows(files):
    view = read('wildberries', files)
    books = {raw: read_xlsx(raw) for raw in files}
    view['positions75'] = {i: files.index(raw)+1 for i, raw in enumerate(books, 1)}
    rows = project81(view, books)
    assert rows == view['native81']
    return rows


def test_full81():
    old, new = _rows(full81())
    assert [old['period'], new['period']] == ['2024-02-05/2024-02-11', '2024-02-12/2024-02-18']
    for row, delivery in [(old, 4000), (new, 7500)]:
        assert (row['sku'], row['qty'], row['sales']) == ('321', 1, 120000)
        assert row['logistics'] == delivery and row['ads'] == 9800
        assert row['net'] == 100000 - delivery - 1000 - 300 - 9800, row
        assert row['refunds'] == 0
        assert all(row[k] is None for k in ('barcode', 'pack', 'name', 'stock'))
        assert row['missing']
    assert 'Файл 2, лист 1, строка 2' in old['refs']
    assert 'Файл 4, лист 1, строка 4' in new['refs']


def test_positions_and_duplicate81():
    files = full81()[::-1]
    old, new = _rows([files[0], *files])
    assert (old['net'], new['net']) == (84900, 81400)
    assert 'Файл 1, лист 1, строка 3' in new['refs']
    assert 'Файл 4, лист 1, строка 2' in old['refs']


def test_partial81():
    old, new = _rows(financial('wildberries'))
    assert all(r['net'] is None and r['sales'] is None and r['ads'] is None for r in (old, new))
    assert new['qty'] == 1 and new['logistics'] == 7500

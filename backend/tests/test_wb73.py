from decimal import Decimal

from test_history203 import financial, read, book
from tasks.native_finance.wb66 import project
from tasks.native_finance.xlsx import read_xlsx


def _docs(gross=1200, qty=1, delta=0):
    files = []
    for raw in financial('wildberries'):
        sheet, = read_xlsx(raw)
        width = max(sheet.rows[0][1])
        rows = [[r.get(c) for c in range(1, width+1)] for _, r in sheet.rows]
        if 'Продажа' in rows[0]:
            _, report = rows
            report[11] = 0
            report[12] = report[7] - sum(report[8:12]) - report[13] + delta
        else:
            header, sale, delivery, fee = rows
            header.append('Вайлдберриз реализовал Товар (Пр)')
            sale.append(gross)
            sale[15:18] = [0, 0, 0]
            sale[19] = qty
            fee[8], fee[10], fee[13], fee[18] = sale[8], 98, sale[13], int(sale[18])+200
        files.append(book([[int(x) if isinstance(x, Decimal) and x == int(x) else x
                            for x in row] for row in rows]))
    return files


def full73() -> list[bytes]:
    return _docs()


def _project(files):
    view = read('wildberries', files)
    row, = project(view, {raw: read_xlsx(raw) for raw in files})
    return row


def test_full73():
    row = _project(full73())
    assert row['complete'] and not row['missing'], row
    assert (row['sku'], row['period'], row['qty']) == ('321', '2024-02-12/2024-02-18', 1)
    assert row['sales'] == 120000
    assert row['amount'] == 100000 - 7500 - 1000 - 300 - 9800
    assert row['refs'] and all('502' in ref for ref in row['refs'])


def test_partial73():
    row = _project(financial('wildberries'))
    assert row['amount'] == 91200 and row['sales'] is None and not row['complete']
    for files in (_docs(gross=1199), _docs(qty=None), _docs(delta=1)):
        partial = _project(files)
        assert not partial['complete'] and partial['missing'], partial

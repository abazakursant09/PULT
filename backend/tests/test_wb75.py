from decimal import Decimal

from test_history203 import book, financial, read
from tasks.native_finance.wb75 import project75
from tasks.native_finance.xlsx import read_xlsx


def _files(conflict=False, mismatch=False):
    docs = financial('wildberries')
    for i in (1, 3):
        sheet, = read_xlsx(docs[i])
        rows = [[cells.get(c) for c in range(1, 24)] for _, cells in sheet.rows]
        header, sale, delivery, fee = rows
        def event(reason, op, srid, amount=None, freight=None):
            row = sale[:6] + [None] * 17
            row[7:10] = reason, 321, amount
            row[13], row[18] = srid, op
            if amount is not None:
                row[6], row[19], row[20] = reason, 1, '2024-02-06'
            else:
                row[11], row[14] = ('К клиенту при продаже' if i == 1 else 'От клиента при возврате'), freight
            return row

        if i == 1:
            first = sale[13]
            second = 'synthetic-sale-75'
            sale[9], delivery[14] = 600, 20
            rows.extend([event('Продажа', 751, second, 400),
                         event('Логистика', 752, second, freight=20)])
        else:
            sale[9], delivery[14] = 2000, 40
            rows.extend([event('Возврат', 753, first, 600),
                         event('Логистика', 754, first, freight=16 if mismatch else 15),
                         event('Возврат', 753 if conflict else 755, second, 400),
                         event('Логистика', 756, second, freight=20)])
        docs[i] = book([[int(x) if isinstance(x, Decimal) and x == int(x) else x
                         for x in row] for row in rows])
    return docs


def full75() -> list[bytes]:
    return _files()


def _read(files):
    return read('wildberries', files), {raw: read_xlsx(raw) for raw in files}


def test_full75():
    files = full75()
    view, books = _read(files)
    rows = project75(view, books)
    assert len(rows) == 2 and len({r['key'] for r in rows}) == 2, rows
    assert len(view['returns75']['rows']) == 2
    assert [(r['refund'], r['reverse']) for r in rows] == [(60000, 1500), (40000, 2000)]
    for row in rows:
        assert row['sku'] == '321' and row['period'] == '2024-02-12/2024-02-18'
        assert row['reason'] is row['compensation'] is None and row['missing']
        assert row['refs'] and 'synthetic' not in row['key']
    assert project75(*_read(files + [files[-1]])) == rows
    assert project75(*_read(files[::-1])) == rows


def test_conflicts75():
    view, books = _read(full75())
    assert not project75(view, {raw: read_xlsx(raw) for raw in _files(conflict=True)})
    mismatch = project75(view, {raw: read_xlsx(raw) for raw in _files(mismatch=True)})
    assert len(mismatch) == 2 and all(r['reverse'] is None for r in mismatch)


def test_cause75():
    view, books = _read(full75())
    refund = next(r for r in view['returns219'] if r['id'] == '753')
    refund['auto220'] = dict(cause='Брак', status='review', refs=['Отчёт, строка 3'])
    assert [r['reason'] for r in project75(view, books)] == ['Брак', None]
    refund['auto220']['status'] = 'hold'
    assert project75(view, books)[0]['reason'] is None


def test_payment75():
    header = ['ID магазина', 'Srid', 'Код номенклатуры', 'RRD ID', 'Тип документа',
              'Обоснование для оплаты', 'Виды логистики, штрафов и корректировок',
              'Валюта', 'Удержания']
    def payment(op, name, amount):
        return ['7100', 'synthetic-sale-1', 321, op, None, 'Удержание', name, 'RUB', amount]
    original = payment(757, 'Компенсация ущерба', -120)
    rows = project75(*_read(full75() + [book([header, original])]))
    assert [row['compensation'] for row in rows] == [12000, None]
    # Same Srid is not a reference to the original payment.
    extra = book([header, original, payment(758, 'Сторно компенсации', 30)])
    view, books = _read(full75() + [extra])
    assert project75(view, books)[0]['compensation'] is None
    # A confirmed upstream net is used once, without subtracting again.
    refund = next(r for r in view['returns219'] if r['id'] == '753')
    refund['auto220'] = dict(status='review', paid=9000, refs=['Сверка выплат, строка 2'])
    assert project75(view, books)[0]['compensation'] == 9000

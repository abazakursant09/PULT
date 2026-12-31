from test_history203 import book, read
from test_mass84 import _wb


def stock85(n):
    days = [f'{day:02}.08.2026' for day in range(1, 32)]
    rows = [['ID магазина', '7100'], ['Артикул WB', 'Склад', *days]]
    for i in range(n):
        rows.append([100001 + i, 'Коледино', *[5 + (i + day) % 8 for day in range(1, 31)], 5 + i % 8])
    return [book(rows)]


def test_wb_august_stock85():
    view = read('wildberries', _wb() + stock85(150))
    rows = view['native81']
    assert len(rows) == 300
    current = {r['sku']: r for r in rows if r['period'] == '2026-08-01/2026-08-31'}
    assert len(current) == 150
    for i in range(150):
        row = current[str(100001 + i)]
        assert row['stock'] == 5 + i % 8, row
        assert 'Остаток на конец периода' not in row['missing']
    previous = [r for r in rows if r['period'] == '2026-07-01/2026-07-31']
    assert len(previous) == 150 and all(r['stock'] is None for r in previous)

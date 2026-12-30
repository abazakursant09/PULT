from test_history203 import book, read
from tasks.native_finance.ozon81 import project81
from tasks.native_finance.xlsx import read_xlsx


def full82(n=150) -> list[bytes]:
    """Два отчёта о начислениях без закупочных цен и расчётных результатов."""
    files = []
    for month, prices, shipping, ads in (
        ('07', (60, 70, 80, 90, 100), 8, 6),
        ('08', (65, 85, 70, 95, 110), 9, 7),
    ):
        rows = [
            [f'Период: с 01.{month}.2026 по 31.{month}.2026'],
            ['ID магазина', '7100'],
            ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
             'Сумма итого, руб.', 'SKU', 'Название товара', 'Количество'],
        ]
        for i in range(n):
            sku = 100001 + i
            gross = prices[i % 5] + (i // 5) % 3 - 1
            operations = [
                ('Продажи', 'Выручка', gross, 1),
                ('Вознаграждение Ozon', 'Комиссия за продажу', -10, None),
                ('Услуги доставки', 'Логистика', -shipping, None),
                ('Продвижение и реклама', 'Оплата за клик', -ads, None),
            ]
            for j, (group, kind, amount, qty) in enumerate(operations, 1):
                rows.append([f'{month}{4*i+j:06}', f'2026-{month}-{1+i%28:02}', group,
                             kind, amount, sku, f'Товар {sku}', qty])
        files.append(book(rows))
    return files


def test_mass82():
    files = full82()
    view = read('ozon', files)
    periods = ['2026-07-01/2026-07-31', '2026-08-01/2026-08-31']
    assert view['intake']['periods'] == periods
    rows = view['native81']
    assert len(rows) == 300
    assert project81(view, {raw: read_xlsx(raw) for raw in files}) == rows
    indexed = {(r['period'], r['sku']): r for r in rows}
    assert len(indexed) == 300

    # Независимые контрольные суммы в копейках, а не данные из XLSX.
    profits = []
    for period, base, gross, net, profit, freight, ads in (
        (periods[0], (-1500, -500, 500, 1500, 2500), 1200000, 840000, 75000, 800, 600),
        (periods[1], (-1200, 800, -700, 1800, 3300), 1275000, 885000, 120000, 900, 700),
    ):
        batch = [indexed[period, str(100001 + i)] for i in range(150)]
        assert all(r['qty'] == 1 and r['refunds'] is None and r['refs'] for r in batch)
        assert all(r['logistics'] == freight and r['ads'] == ads for r in batch)
        assert sum(r['sales'] for r in batch) == gross
        assert sum(r['net'] for r in batch) == net
        actual = [r['net'] - 5000 - 100 for r in batch]
        expected = [p + offset for _ in range(10) for offset in (-100, 0, 100) for p in base]
        assert actual == expected and sum(actual) == profit
        assert sum(p < 0 for p in actual) == 60
        assert sum(p > 0 for p in actual) == 90
        profits.append(actual)
    pairs = list(zip(*profits))
    assert sum(a < 0 < b for a, b in pairs) == 30
    assert sum(a > 0 > b for a, b in pairs) == 30

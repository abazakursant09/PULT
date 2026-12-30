"""Два апрельских заказа одного SKU, два майских возврата платежей."""
from test_history203 import read
from test_standalone10 import market_books, ym_services, _event, _pay
from tasks.native_finance.xlsx import read_xlsx
from tasks.native_finance.ym75 import project75


def full75() -> list[bytes]:
    files = market_books()
    files[2] = _pay([
        _event('555', 89, '703', 'test-sku', '803'),
        _event('556', -31, '701', 'test-sku', '801', '2026-04-30',
               kind='Возврат', source='Возврат платежа покупателя'),
        _event('557', -32, '702', 'test-sku', '802', '2026-04-30',
               kind='Возврат', source='Возврат платежа покупателя'),
    ], 26)
    files[-1] = ym_services('2026-05', '2026-05-03', [
        ('Доставка', 70, '703', 'test-sku'),
        ('Обратная логистика', 11, '701', 'test-sku'),
        ('Обратная логистика', 12, '702', 'test-sku'),
    ])
    return files


def _books(files):
    return {raw: read_xlsx(raw) for raw in files}


def test_full75():
    files = full75()
    view = read('yandex', files)
    assert view['intake']['periods'] == ['2026-04-01/2026-04-30', '2026-05-01/2026-05-31']
    rows = project75(view, _books(files))
    assert sorted((r['refund'], r['reverse']) for r in rows) == [(3100, 1100), (3200, 1200)]
    assert len({r['key'] for r in rows}) == 2
    assert all(r['sku'] == 'test-sku' and r['period'] == view['intake']['periods'][1]
               and r['reason'] is None and r['compensation'] is None
               and r['missing'] and len(r['refs']) >= 4 for r in rows)
    assert project75(view, _books(files[::-1] + files)) == rows
    assert read('yandex', files + [files[2]])['returns75']['rows'] == view['returns75']['rows']
    assert len(view['returns75']['rows']) == 2


def test_cause_only_for_matching_payment_without_hold():
    files = full75()
    view = read('yandex', files)
    entry = next(r for r in view['returns219'] if r['id'] == '556')
    entry['auto220'] = dict(status='review', cause='Не подошёл размер', refs=['Лист 1, строка 9'])
    rows = project75(view, _books(files))
    assert {r['refund']: r['reason'] for r in rows} == {3100: 'Не подошёл размер', 3200: None}
    entry['auto220']['status'] = 'hold'
    assert all(r['reason'] is None for r in project75(view, _books(files)))


def test_no_allocation_of_delivery_or_discount():
    files = full75()
    files[-1] = ym_services('2026-05', '2026-05-03', [('Доставка', 70, '701', 'test-sku')])
    files[2] = _pay([
        _event('556', -31, '701', 'test-sku', '801', '2026-04-30',
               kind='Возврат', source='Возврат платежа покупателя'),
        _event('558', 4, '701', 'test-sku', '801', '2026-04-30', source='Компенсация за скидку'),
        _event('559', 1, '701', 'test-sku', '801', '2026-04-30',
               kind='Удержание', source='Возврат компенсации за скидку'),
        _event('555', 89, '703', 'test-sku', '803'),
    ], 61)
    row, = project75(read('yandex', files), _books(files))
    assert row['refund'] == 3100 and row['reverse'] is row['compensation'] is None


def test_split_payment_is_not_two_proven_returns():
    files = market_books()
    rows = project75(read('yandex', files), _books(files))
    assert len(rows) == 1 and rows[0]['reverse'] is None
    assert not project75(read('yandex', files), _books(files[1:]))

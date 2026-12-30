from test_history203 import financial, read
from test_ym81 import full81


def test_matched_payments_and_dispatch_do_not_prove_buyout():
    rows = read('yandex', full81())['native81']
    assert len(rows) == 2
    for row in rows:
        assert row['net'] is not None and row['refunds'] == 0 and row['refs']
        assert row['qty'] is None and row['sales'] is None
        assert any('Передано в доставку' in s and 'не подтверждает выкуп' in s
                   for s in row['missing'])
        assert any('Валовые продажи' in s and 'до удержаний' in s and 'Платёж' in s
                   for s in row['missing'])


def test_incomplete_reconciliation_is_a_separate_gap():
    first, second = read('yandex', financial('yandex'))['native81']
    assert first['net'] is None and second['net'] == 1700
    for row in (first, second):
        assert row['qty'] is None and row['sales'] is None
        assert any(s.startswith('Выкупленные штуки') for s in row['missing'])
        assert any(s.startswith('Валовые продажи') for s in row['missing'])
    assert 'Не сверены все платежи и услуги по SKU' in first['missing']

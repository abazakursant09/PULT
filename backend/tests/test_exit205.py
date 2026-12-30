from tasks.native_finance.exit205 import assess


def _item(**changes):
    return dict(dict(sku='A', market='ozon', profit=-4100, weekly_profit=[300, -2300, -2100],
                     group=None, extra=3, cost=20, price=106, offer=101, fee_bps=5000,
                     variable=5, storage=10), **changes)


def test_confirmed_losses_and_same_volume():
    line, = assess([_item()])
    assert 'кандидат на вывод' in line and '−41,00 ₽' in line
    # Commission on 101 is 51 per unit, not 151.5 rounded once for the lot.
    # Now: 3*(101-51-20-5)=75. Later: 3*(106-53-20-5)-10=74.
    assert '0,75 ₽' in line and '0,74 ₽' in line and 'сейчас выгоднее на 0,01 ₽' in line
    assert 'не гарантия' in line
    assert 'результаты равны' in assess([_item(storage=9)])[0]
    assert 'позже выгоднее на 0,09 ₽' in assess([_item(storage=0)])[0]


def test_no_single_or_stale_loss():
    for weeks in (None, [], [-100], [-50, None], [False, -3], [-5, -4, 0], [-4, 3, -5]):
        assert 'кандидат на вывод' not in assess([_item(weekly_profit=weeks)])[0]
    for profit in (None, 0, 100):
        assert 'кандидат на вывод' not in assess([_item(profit=profit)])[0]
    assert 'двух последних' in assess([_item(weekly_profit=[-1])])[0]
    assert 'не подтверждён' in assess([_item(profit=None)])[0]


def test_missing_sale_inputs_do_not_hide_losses():
    for field in ('extra', 'price', 'offer', 'variable', 'fee_bps', 'storage', 'cost'):
        for value in (None, -1, True):
            line, = assess([_item(**{field: value})])
            assert 'кандидат на вывод' in line and 'Сценарий' not in line
    for changes in (dict(extra=0), dict(fee_bps=10000), dict(offer=110)):
        assert 'Сценарий' not in assess([_item(**changes)])[0]
    for bps in (0, 9999):
        assert 'Сценарий' in assess([_item(fee_bps=bps)])[0]


def test_priority_limit_and_duplicate():
    rows = [_item(sku=str(i), profit=-i) for i in range(1, 6)]
    assert [s.split()[1] for s in assess(rows)] == ['5', '4', '3']
    assert 'повтор' in assess(rows + rows)[0]
    assert len(assess([])) == 1

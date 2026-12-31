from dataclasses import replace

import pytest

from tasks.native_finance.delivery200 import Delivery, expensive_deliveries


def sample(market='ozon'):
    return [Delivery(market, 'shop', '2026-04', str(i), 'SKU', 'forward', 'A-B',
                     'standard/1kg/v1', 1, cents, (('test.xlsx', 'Доставка', i),), True)
            for i, cents in enumerate([9800, 9900, 10001, 10200, 10400, 15002], 2)]


@pytest.mark.parametrize('market', ['wildberries', 'ozon', 'yandex'])
def test_precise_evidence_not_loss(market):
    rows = sample(market)
    rows[-1] = replace(rows[-1], refs=rows[-1].refs + (('correction.xlsx', 'Сторно', 8),))
    flag, = expensive_deliveries(rows + rows[::-1])
    assert flag['refs'] == rows[-1].refs
    assert flag['medianRefs'] == rows[2].refs
    assert flag['upperMedianCents'] == 10001
    assert flag['deviationCents'] == 5001
    assert flag['peerCount'] == 5
    assert 'loss' not in flag and 'не доказывает' in flag['action']
    assert not expensive_deliveries(rows[:-1] + [replace(rows[-1], cents=15001)])


@pytest.mark.parametrize('change', [
    dict(market='yandex'), dict(store='other'), dict(period='2026-05'),
    dict(direction='reverse'), dict(direction='unknown'), dict(sku='other'),
    dict(route='B-A'), dict(tariff=''), dict(tariff='standard/2kg/v1'),
    dict(units=2), dict(confirmed=False), dict(cents=-100), dict(refs=()),
    dict(refs=(('test.xlsx', 'Доставка', 0),)),
])
def test_no_comparable_sample(change):
    rows = sample()
    rows[0] = replace(rows[0], **change)
    assert not expensive_deliveries(rows * 2)


def test_conflicting_charge_or_shared_row():
    rows = sample()
    for conflict in (replace(rows[-1], cents=12000), replace(rows[0], operation='copy')):
        assert not expensive_deliveries(rows + [conflict])
        assert not expensive_deliveries([conflict] + rows)


def test_frequent_high_tariff_is_not_an_isolated_outlier():
    rows = sample()
    rows[3:5] = [replace(row, cents=15002) for row in rows[3:5]]
    assert not expensive_deliveries(rows)

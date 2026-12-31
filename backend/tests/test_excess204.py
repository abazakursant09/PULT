import pytest

from tasks.native_finance.excess204 import assess


def _item(**changes):
    return dict(dict(sku='A', market='wildberries', stock=10, balance=30,
                     incoming=12, sold=5, days=7, horizon=10, cost=12345,
                     weekly=[5], revenue=90000, lead=3), **changes)


@pytest.mark.parametrize('market', ['wildberries', 'ozon', 'yandex'])
def test_round_up_demand_and_ignore_incoming_and_report_balance(market):
    row = assess([_item(market=market)])['A']
    assert row['extra'] == 2  # 10 - ceil(50 / 7)
    assert row['value'] == 24690
    assert '246,90 ₽' in row['line']


@pytest.mark.parametrize('change', [
    {'stock': None}, {'sold': None}, {'days': None}, {'days': 0}, {'horizon': 0},
    {'stock': -1}, {'sold': -1}, {'sold': False}, {'horizon': None},
])
def test_unknown_is_not_zero(change):
    row = assess([_item(**change)])['A']
    assert row['extra'] is None and row['value'] is None and row['line']


def test_separate_skus_and_missing_cost():
    result = assess([_item(sold=0, cost=None), _item(sku='B', sold=7),
                     _item(sku='C', sold=9, cost=None), _item(sku='D', stock=0)])
    assert [(result[k]['extra'], result[k]['value']) for k in 'ABCD'] == [
        (10, None), (0, 0), (0, None), (0, 0)]
    assert 'себестоимост' in result['A']['line'].lower()


def test_no_float_rounding():
    row = assess([_item(stock=10**16 + 4, sold=10**16 + 1, days=3, horizon=3)])['A']
    assert row['extra'] == 3


def test_duplicate_is_not_a_second_sale():
    row = assess([_item(), _item(stock=20)])['A']
    assert row['extra'] is row['value'] is None

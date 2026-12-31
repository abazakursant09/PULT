"""Synthetic kopeck controls for the profit matrix."""
import pytest

from tasks.native_finance.matrix205 import assess, clearance


def item(sku, profit, weeks=None):
    return dict(sku=sku, market='wildberries', profit=profit, weekly_profit=weeks)


def test_positive_share_and_losses():
    rows = [item(str(i), p) for i, p in enumerate([8000, 1500, 500, -1234, 0])]
    result = assess(rows)
    assert [r['abc'] for r in result.values()] == ['A', 'B', 'C', None, None]
    assert 'Убыток 12,34' in result['3']['line']
    assert 'Нулевой' in result['4']['line']
    assert result == assess(rows[::-1])


def test_ties_and_unknown_store_total():
    rows = [item('a', 70), item('b', 15), item('c', 15)]
    assert {r['abc'] for r in assess(rows).values()} == {'A'}
    rows.append(item('d', None, [1] * 4))
    result = assess(rows)
    assert all(r['abc'] is None for r in result.values())
    assert result['d']['xyz'] is None


@pytest.mark.parametrize('profit,weeks,expected', [
    (40, [9, 11, 9, 11], 'X'), (16, [3, 5, 3, 5], 'Y'),
    (20, [-1, 7, 7, 7], 'Z'), (3, [0, 1, 1, 1], 'Z'),
    (0, [0] * 4, None), (-4, [-1] * 4, None),
    (40, [10, 10, 10, 9], None), (30, [10] * 3, None),
    (30, [10, None, 10, 10], None), (4, [True] * 4, None),
    (40, None, None),
])
def test_profit_not_sales(profit, weeks, expected):
    row = dict(item('s', profit, weeks), weekly=[1] * 4, revenue=999)
    result = assess([row])['s']
    assert result['xyz'] == expected
    assert 'недельной прибыли' in result['line']


def test_scope_and_window():
    rows = [item('a', 4, [1] * 4), item('b', 5, [1] * 5)]
    assert all(r['xyz'] is None for r in assess(rows).values())
    with pytest.raises(ValueError):
        assess(rows + rows)
    with pytest.raises(ValueError):
        assess([rows[0], dict(rows[1], market='ozon')])


def test_scenario_rounds_each_fee_before_quantity():
    row = dict(extra=3, cost=10, price=150, offer=50, fee_bps=100, variable=1, storage=301)
    # 3*(50-1-10-1)=114; 3*(150-2-10-1)-301=110.
    lines = clearance(row)
    assert len(lines) <= 3 and '1,14 ₽' in lines[0] and '1,10 ₽' in lines[0]
    assert '0,04 ₽' in lines[1] and 'не гарантия' in lines[1]
    for invalid in [dict(extra=0), dict(fee_bps=10000), dict(storage=None), dict(cost=True)]:
        assert '₽' not in ''.join(clearance(dict(row, **invalid)))

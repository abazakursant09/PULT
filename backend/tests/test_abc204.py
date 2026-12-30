"""Synthetic store snapshots; no XLSX or external data required."""
import pytest

from tasks.native_finance.abc204 import assess


def item(sku, revenue, weekly=None, market='wildberries'):
    return dict(sku=sku, market=market, revenue=revenue, weekly=weekly)


@pytest.mark.parametrize('market', ['wildberries', 'ozon', 'yandex'])
def test_exact_boundaries_positive_turnover_only(market):
    rows = [item(str(i), x, market=market) for i, x in enumerate([80, 15, 5, 0, -70])]
    result = assess(rows)
    assert [result[r['sku']]['abc'] for r in rows] == ['A', 'B', 'C', None, None]
    assert assess(rows[::-1]) == result


def test_ties_cross_both_thresholds_as_groups():
    rows = [item(str(i), x) for i, x in enumerate([65, 12, 12, 5, 5, 1])]
    result = assess(rows)
    assert [result[r['sku']]['abc'] for r in rows] == ['A', 'A', 'A', 'B', 'B', 'C']
    assert assess(rows[::-1]) == result


@pytest.mark.parametrize('weekly,expected', [
    ([9, 11, 9, 11], 'X'), ([8, 12, 8, 12], 'Y'), ([3, 5, 3, 5], 'Y'),
    ([0, 1, 1, 1], 'Z'), ([1, 1, 1, 1, 10], 'Z'),
    (None, None), ([1, 1, 1], None), ([0] * 4, None),
    ([1, 1, None, 1, 1], None), ([1, -1, 1, 1], None), ([True] * 4, None),
])
def test_weekly_sales(weekly, expected):
    result = assess([item('321', 100, weekly)])['321']
    assert result['abc'] == 'A' and result['xyz'] == expected
    assert 'стабильность продаж' in result['line']


def test_unknown_denominator_does_not_hide_known_sales():
    rows = assess([item('a', None, [2] * 4), item('b', 500)])
    assert all(r['abc'] is None for r in rows.values())
    assert rows['a']['xyz'] == 'X' and rows['b']['xyz'] is None
    assert assess([]) == {}


def test_ambiguous_scope():
    with pytest.raises(ValueError):
        assess([item('a', 1), item('a', 2)])
    with pytest.raises(ValueError):
        assess([item('a', 1), item('b', 2, market='ozon')])

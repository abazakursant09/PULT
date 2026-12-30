"""Synthetic batches, calendar days, no external sources."""
from datetime import date, timedelta

import pytest

from tasks.native_finance.lead210 import lead


def batch(key, days, **changes):
    ordered = date(2024, 2, 27)
    row = dict(market='wildberries', store='7100', sku='321', batch=key,
               ordered=ordered.isoformat(), available=(ordered + timedelta(days=days)).isoformat(),
               complete=True)
    return {**row, **changes}


def result(rows):
    return lead(rows, 'wildberries', '7100', '321', '2024-03-08')


def test_scope_and_cutoff():
    a = batch('A', 1)
    rows = [a, a.copy(), batch('B', 10), batch('A', 11), batch('C', 4, complete=False),
            batch('A', 2, market='ozon'), batch('A', 3, store='7101'), batch('A', 4, sku='322')]
    assert result(rows) == dict(days=10, count=2, reason='')
    assert result(rows[::-1]) == result(rows)


def test_p90_nearest_rank():
    rows = [batch(str(n), n) for n in range(1, 11)]
    assert result(rows)['days'] == 9
    assert result(rows + [batch('extra', 10)])['days'] == 10
    assert result([batch('one', 0), batch('two', 0)])['days'] == 0


@pytest.mark.parametrize('bad', [
    batch('A', 2), batch('B', -1), batch(' ', 4), batch('B', 1, complete=1),
    batch('B', 2, available='2024-02-30'), batch('B', 1, ordered=None),
])
def test_one_confirmed_batch_is_not_enough(bad):
    answer = result([batch('A', 2), bad])
    assert answer['days'] is None and answer['count'] == 1 and answer['reason']


@pytest.mark.parametrize('conflict', [
    batch(' A ', 5), batch('A', 2, complete=False),
    batch('A', 3, ordered='2024-02-28'),
])
def test_conflicting_evidence_vetoes_even_with_two_other_batches(conflict):
    rows = [batch('A', 2), batch('B', 4), batch('C', 6), conflict]
    answer = result(rows)
    assert answer['days'] is None and answer['count'] == 2 and answer['reason']
    assert result(rows[::-1]) == answer

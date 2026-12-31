import pytest

from tasks.native_finance.limit223 import limit


@pytest.mark.parametrize("baseline,before,current,now,gross,cap", [
    (101, 3, 50, 2, 17, 16),
    (100, 2, 120, 3, 30, 29),
    (100, 2, 49, 1, 1, 0),
    (100, 2, 50, 1, 0, None),
    (100, 3, 34, 1, -1, None),
    (0, 1, 5, 1, -5, None),
    (10**25 + 1, 2, 0, 1, 5 * 10**24, 5 * 10**24 - 1),
])
def test_normalized_saving_and_strict_cap(baseline, before, current, now, gross, cap):
    result = limit(baseline, before, current, now)
    assert result["gross"] == gross
    assert type(result["gross"]) is int
    assert result["cap"] == cap
    assert result["note"]


@pytest.mark.parametrize("index", range(4))
@pytest.mark.parametrize("invalid", [None, True, -1, 1.0, "1"])
def test_unknown_or_invalid_input(index, invalid):
    args = [100, 2, 30, 1]
    args[index] = invalid
    result = limit(*args)
    assert result["gross"] is result["cap"] is None
    assert result["note"]


@pytest.mark.parametrize("before,now", [(0, 1), (1, 0)])
def test_no_comparable_sales(before, now):
    result = limit(100, before, 20, now)
    assert result["gross"] is result["cap"] is None

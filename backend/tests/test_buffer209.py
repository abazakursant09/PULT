import pytest

from tasks.native_finance.buffer209 import buffer


def period(sold, days=7):
    return dict(sold=sold, days=days, availableDays=days)


def test_daily_peak_and_day_weighted_mean():
    rows = [period(6, 2), period(4, 4), period(0, 4)]
    assert buffer(rows, 5) == 10  # (3 - 10/10) * 5
    assert buffer(rows[::-1], 0) == 0


def test_round_only_after_scaling():
    rows = [period(1), period(2), period(3)]
    assert buffer(rows, 7) == 1
    assert buffer(rows, 8) == 2
    assert buffer([period(0)] * 3, 5) == 0
    assert buffer([period(4)] * 3, 9) == 0


@pytest.mark.parametrize("lead", [None, -1, True, 2.5, "3"])
def test_invalid_lead(lead):
    assert buffer([period(3)] * 3, lead) is None


@pytest.mark.parametrize("bad", [
    None, {}, {"sold": 1, "days": 7}, period(-1), period(1, 0), period(1, -2),
    period(True), period(1.0), period(2, True), dict(period(1), availableDays=6),
    dict(period(1), availableDays=8), dict(period(1, 1), availableDays=True),
])
def test_invalid_period_is_not_skipped(bad):
    assert buffer([period(2)] * 3 + [bad], 5) is None


def test_too_little_history():
    for rows in (None, [], [period(2), period(3)]):
        assert buffer(rows, 5) is None

from calendar import monthrange

from tasks.native_finance.season209 import season


def month(year, number, daily):
    days = monthrange(year, number)[1]
    prefix = f"{year}-{number:02d}"
    return dict(start=prefix + "-01", end=f"{prefix}-{days:02d}",
                sold=days * daily, availableDays=days)


def history():
    return [month(2024, 2, 2), month(2024, 3, 3),
            month(2025, 2, 3), month(2025, 3, 4)]


def march(rows):
    return season(rows, "2026-03-01", "2026-03-31")


def test_daily_rates_leap_year_and_exact_mean():
    rows = history()
    assert march(rows) == (17, 12)  # (3/2 + 4/3) / 2
    assert march(rows[::-1] + [dict(rows[0]), month(2026, 3, 0)]) == (17, 12)
    assert march(rows + [month(2023, 2, 1), month(2023, 3, 2)]) == (29, 18)


def test_january_uses_previous_december():
    rows = [month(2023, 12, 4), month(2024, 1, 2),
            month(2024, 12, 2), month(2025, 1, 1)]
    assert season(rows, "2026-01-01", "2026-01-31") == (1, 2)


def test_two_recent_pairs_and_consistency_required():
    rows = history()
    assert march(rows[:-1]) is None
    assert march(rows[:2] * 2) is None
    assert march(rows + [month(2024, 3, 9)]) is None
    assert march(rows[:-1] + [month(2025, 3, 1)]) is None
    assert march(rows + [month(2023, 2, 2), month(2023, 3, 1)]) is None
    assert march([month(2024, 2, 0)] + rows[1:]) is None


def test_full_months_and_uninterrupted_availability():
    rows = history()
    assert season(rows, "2026-03-02", "2026-03-31") is None
    assert season(rows, "2026-03-01", "2026-03-30") is None
    for change in (dict(availableDays=28), dict(availableDays=None), dict(sold=True),
                   dict(sold=-1), dict(end="2024-02-28"), dict(start="bad")):
        assert march([dict(rows[0], **change)] + rows[1:]) is None

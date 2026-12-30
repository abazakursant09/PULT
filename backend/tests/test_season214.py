from tasks.native_finance.season214 import season


def march(year, sold):
    return dict(start=f"{year}-03-01", end=f"{year}-03-31", sold=sold)


def feb(year, days, sold):
    return dict(start=f"{year}-02-01", end=f"{year}-02-{days}", sold=sold)


A, B, LAST = march(2021, 30), march(2023, 10), march(2025, 999)


def test_lower_median_excludes_reference_and_other_months():
    assert season([B, A, feb(2025, 28, 50), LAST]) == 10
    assert season([B, march(2020, 20), A, LAST]) == 20
    assert season([A, march(2024, 0), LAST]) == 0


def test_distinct_years_and_duplicate_conflicts():
    assert season([A, A, LAST]) is None
    assert season([A, A, B, LAST]) == 10
    assert season([A, B, march(2021, 31), LAST]) is None
    assert season([A, B, march(2025, 1), LAST]) is None


def test_february_requires_equal_lengths_without_scaling():
    history = [feb(2020, 29, 1), feb(2021, 28, 20)]
    assert season(history + [feb(2025, 28, 0)]) is None
    assert season(history + [feb(2022, 28, 30), feb(2025, 28, 0)]) == 20
    assert season(history + [feb(2024, 29, 5), feb(2028, 29, 0)]) == 1


def test_no_future_data_even_in_other_months():
    assert season([A, B, march(2026, 42), LAST]) is None
    assert season([A, B, dict(start="2025-04-01", end="2025-04-30", sold=1), LAST]) is None


def test_requires_full_months_iso_dates_and_integer_sales():
    assert season([]) is None
    for bad in (dict(LAST, start="2025-03-02"), dict(LAST, end="2025-03-30"),
                dict(LAST, end="2025-04-30"), dict(LAST, start="20250301"),
                dict(LAST, end="2025-03-32"), dict(LAST, sold=True), dict(LAST, sold=1.5)):
        assert season([A, B, bad]) is None
    assert season([A, B, feb(2024, 28, 10), LAST]) is None

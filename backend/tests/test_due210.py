import pytest

from tasks.native_finance.due210 import due


def check(**changes):
    args = dict(end="2024-02-28", stock=12, sold=6, days=3, lead=2, safety=2, incoming=0)
    return due(**{**args, **changes})


def test_end_of_day_and_exact_threshold():
    result = check()
    assert result["arrival"] == "2024-03-04"
    assert result["order"] == "2024-03-02"
    assert check(stock=13)["arrival"] == "2024-03-05"
    assert check(stock=3, lead=0)["order"] == "2024-02-29"


def test_fractional_rate_and_year_boundary():
    result = check(end="2025-12-30", stock=4, sold=3, days=5, lead=1)
    assert result["arrival"] == "2026-01-03"
    assert result["order"] == "2026-01-02"


@pytest.mark.parametrize("lead", [5, 6])
def test_deadline_already_passed_at_close(lead):
    result = check(lead=lead)
    assert "прошёл" in result["reason"]
    assert result["order"] == ("2024-02-28" if lead == 5 else "2024-02-27")


@pytest.mark.parametrize("stock", [0, 1, 2])
def test_already_at_or_below_safety(stock):
    result = check(stock=stock)
    assert result["arrival"] == "2024-02-28"
    assert result["order"] == "2024-02-26"
    assert "уже достигнут" in result["reason"]


@pytest.mark.parametrize("changes", [
    {"incoming": None}, {"incoming": 1}, {"incoming": False}, {"incoming": -1},
    {"stock": True}, {"stock": -1}, {"sold": 0}, {"sold": 2.0}, {"days": 0},
    {"days": None}, {"lead": -1}, {"safety": -1}, {"safety": "1"},
    {"end": None}, {"end": "2023-02-29"}, {"end": "20240228"},
    {"end": "9999-12-31"}, {"end": "0001-01-01", "lead": 10},
])
def test_hold_has_no_dates(changes):
    result = check(**changes)
    assert result["order"] is result["arrival"] is None
    assert result["reason"].startswith("HOLD")

from tasks.native_finance.deadline220 import deadline


def test_calendar_days_and_deadline_boundary():
    start, end = "2024-02-28", "2024-03-01"
    assert "осталось 2 дн." in deadline(start, end, start)
    assert "в день проверки" in deadline(start, end, end)
    assert "Просрочка на 2024-03-02: 1 дн." in deadline(start, end, "2024-03-02")


def test_no_inferred_deadline_or_current_date():
    assert "Срок не указан" in deadline("2026-01-01", None, "2026-02-01")
    assert "дата проверки" in deadline(None, "2026-02-01", None)
    assert "осталось 1 дн." in deadline(None, "2026-02-01", "2026-01-31")


def test_invalid_or_inconsistent_dates():
    day = "2026-03-01"
    for bad in ("", "2026-02-29", "20260301", "01.03.2026", "2026-03-01T00:00"):
        for args in ((bad, day, day), (day, bad, day), (day, day, bad)):
            assert "ГГГГ-ММ-ДД" in deadline(*args)
    assert "раньше даты возврата" in deadline(day, "2026-02-28", day)
    assert "позже даты проверки" in deadline(day, day, "2026-02-28")

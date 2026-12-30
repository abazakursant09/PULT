from datetime import date

import pytest

from tasks.native_finance.coverage208 import coverage


START, END = "2024-02-28", "2024-03-01"


def stocks():
    return [dict(sku="A", date=day, warehouse=warehouse, available=qty,
                 reserved=2, incoming=7, ref=f"Лист 1, строка {i}")
            for i, (day, warehouse, qty) in enumerate([
                (START, "Север", 1), (START, "Юг", 2),
                ("2024-02-29", "Север", 0), ("2024-02-29", "Юг", 0),
                (END, "Север", 0), (END, "Юг", 1),
            ], 2)]


def test_count_days_not_warehouses():
    rows = stocks()
    rows.extend([dict(rows[0], sku="B"), dict(rows[0], date="2024-02-27")])
    assert coverage(rows[::-1], START, END, "A") == 2
    assert coverage(rows, date.fromisoformat(START), date.fromisoformat(END), "A") == 2
    assert coverage(rows, "2024-02-29", "2024-02-29", "A") == 0
    assert coverage(rows, START, END, "B") is None


def test_missing_or_duplicate_snapshots():
    rows = stocks()
    for incomplete in (None, [], rows[1:], rows[:-2], rows[:2] + rows[4:],
                       rows + [rows[0]], rows + [dict(rows[0], warehouse=" север ", available=9)]):
        assert coverage(incomplete, START, END, "A") is None
    assert coverage(rows, END, START, "A") is None
    assert coverage(rows, "2024-02-30", END, "A") is None


@pytest.mark.parametrize("change", [
    {"warehouse": "Центр"}, {"warehouse": " "}, {"date": "2024-02-30"},
    {"available": True}, {"available": -1}, {"available": None}, {"available": 1.0},
])
def test_strict_daily_values(change):
    rows = stocks()
    rows[-1].update(change)
    assert coverage(rows, START, END, "A") is None

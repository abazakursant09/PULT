import pytest

from tasks.native_finance.merge210 import merge


def _row(**overrides):
    return dict({"sku": "42", "date": "2026-10-31", "warehouse": "А",
                 "available": 7, "reserved": 0, "incoming": None,
                 "ref": "Лист 1 · строка 5"}, **overrides)


def test_repeat_preserves_first_source_and_does_not_add():
    first = _row()
    repeat = _row(ref="Лист 2 · строка 8")
    result = merge([[first, repeat], [], [repeat]])
    assert result == [first]
    assert result[0] is not first
    assert first["available"] == 7 and repeat["ref"] == "Лист 2 · строка 8"


def test_distinct_snapshot_keys_are_kept():
    rows = [_row(), _row(sku="43"), _row(date="2026-10-30"), _row(warehouse="Б")]
    assert merge([rows[:2], rows[2:]]) == rows
    assert merge([]) == merge([[]]) == []


@pytest.mark.parametrize("change", [
    {"available": 8}, {"reserved": False}, {"incoming": 0}, {"available": 7.0},
    {"reserved": None}, {"sold": 1},
])
def test_any_conflict_rejects_the_entire_result(change):
    assert merge([[_row(), _row(sku="43")], [_row(**change)]]) is None


def test_absent_field_is_not_a_confirmed_match():
    missing = _row()
    del missing["incoming"]
    assert merge([[missing, _row()]]) is None
    assert merge([[_row(), missing]]) is None
    assert merge([[_row(warehouse=" ")]]) is None

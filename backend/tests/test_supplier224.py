import pytest

from tasks.native_finance.supplier224 import supplier


ROW = dict(supplier="Север", batch="01", inspected=10, defects=1)


def test_distinct_batches_not_defect_count_or_repeat_rows():
    other = dict(ROW, batch="02", defects=10)
    rows = [ROW, ROW.copy(), other, dict(ROW, supplier="Юг")]
    signal = supplier(rows)
    assert signal == supplier(rows[::-1])
    assert "«Север» — 2" in signal and "Юг" not in signal
    assert "Причина дефектов не установлена" in signal


@pytest.mark.parametrize("rows", [
    None, [], [None], [ROW], [ROW, ROW.copy()], [ROW, dict(ROW, batch=" 01 ")],
    [ROW, dict(ROW, supplier="Юг", batch="02")],
    [ROW, dict(ROW, batch="02", defects=0)],
])
def test_no_repeated_defects(rows):
    assert supplier(rows) == ""


@pytest.mark.parametrize("change", [
    dict(inspected=None), dict(inspected=True), dict(inspected=0),
    dict(defects=True), dict(defects=1.5), dict(defects=-1), dict(defects=11),
    dict(supplier=None), dict(batch=" "), dict(batch=None),
])
def test_invalid_rows_cannot_trigger_review(change):
    assert supplier([ROW, None, {}, {**ROW, "batch": "02", **change}]) == ""

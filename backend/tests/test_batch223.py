from tasks.native_finance.batch223 import batch


ROW = dict(batch="001", order="A", defect="Трещина")


def test_distinct_orders_count_once():
    rows = [ROW, ROW, dict(ROW, order=" A "), dict(ROW, order="B")]
    message = batch(rows)
    assert "001" in message and "Трещина" in message and "(2)" in message
    assert batch(rows[::-1]) == message


def test_no_signal_across_batches_defects_or_duplicate_orders():
    assert batch([]) == ""
    assert batch([ROW, ROW, dict(ROW, order="B", batch="1"),
                  dict(ROW, order="C", defect="Скол")]) == ""


def test_incomplete_rows_cannot_establish_recurrence():
    rows = [None, {}, ROW]
    for field in ROW:
        for value in (None, "  ", 1):
            rows.append(dict(ROW, order="B") | {field: value})
    assert batch(rows) == ""

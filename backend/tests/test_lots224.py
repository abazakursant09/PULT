from tasks.native_finance.lots224 import lots


def lot(batch, inspected, defects, supplier="Север"):
    return dict(supplier=supplier, batch=batch, inspected=inspected, defects=defects)


HIGH = lot("001", 30, 6)
LOW = lot("002", 1000, 10)


def test_compares_inspected_rates_not_defect_counts():
    rows = [LOW, None, HIGH, lot("003", 50, 5), lot("004", 2, 2)]
    message = lots(rows)
    assert message == lots(rows[::-1])
    assert message.index("001") < message.index("002")
    assert "20,00% (6 из 30)" in message and "1,00% (10 из 1000)" in message
    assert "003" not in message and "004" not in message


def test_zero_defects_is_observed_not_missing():
    message = lots([HIGH, lot("002", 30, 0, "Юг")])
    assert "Север" in message and "Юг" in message and "0 из 30" in message


def test_insufficient_tied_and_replayed_batches():
    for rows in (None, [], [None], [HIGH], [HIGH, HIGH.copy()],
                 [HIGH, lot("002", 29, 0)], [HIGH, lot("002", 100, 20)]):
        assert lots(rows) == ""
    assert lots([HIGH, HIGH.copy(), LOW]) == lots([HIGH, LOW])


def test_conflicting_or_invalid_evidence_blocks_comparison():
    for row in (lot("001", 30, 5), lot("001", 30, 6, "Юг"), lot(" ", 30, 0),
                lot("003", 30, 0, None), lot("003", 30, None), lot("003", None, 0),
                lot("003", 30, False), lot("003", 30.0, 0), lot("003", 30, -1),
                lot("003", 30, 31), {}):
        assert lots([HIGH, LOW, row]) == ""

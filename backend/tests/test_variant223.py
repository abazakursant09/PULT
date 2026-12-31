from tasks.native_finance.variant223 import variant


def row(name, sold, returned):
    return dict(variant=name, sold=sold, returned=returned)


HIGH = row("Синий", 30, 3)
VOLUME = row("Белый", 1000, 50)


def test_rate_beats_count_at_both_gap_thresholds():
    rows = [VOLUME, None, HIGH, row("Малый", 2, 2)]
    message = variant(rows)
    assert message == variant(rows[::-1])
    assert "«Синий»" in message and "10,0%" in message and "3 из 30" in message
    assert "«Белый»" in message and "5,0%" in message
    assert "Малый" not in message


def test_no_signal_without_clear_leader_or_comparable_sample():
    for rows in (None, [], [None], [HIGH], [HIGH, row("А", 29, 0)],
                 [HIGH, row("А", 100, 10)], [HIGH, row("А", 100, 6)],
                 [row("А", 100, 6), row("Б", 100, 2)],
                 [row("А", 30, 2), row("Б", 100, 0)]):
        assert variant(rows) == ""
    assert variant([HIGH, row("А", 30, 0)])


def test_replay_not_added_and_conflicting_aggregate_blocks_signal():
    assert variant([HIGH, HIGH.copy(), VOLUME]) == variant([HIGH, VOLUME])
    assert variant([HIGH, row(" синий ", 29, 1), VOLUME]) == ""
    assert variant([HIGH, row("А", 15, 0), row("А", 15, 0)]) == ""


def test_invalid_values_are_not_zero_returns():
    for bad in ({}, "x", row(None, 30, 0), row(" ", 30, 0), row("А", None, 1),
                row("А", True, 1), row("А", 30, False), row("А", 30, None),
                row("А", 30, -1), row("А", 30, 31), row("А", 30.0, 1)):
        assert variant([HIGH, VOLUME, bad]) == ""

import pytest

from tasks.native_finance.trust214 import trust


def history(*nets):
    return [dict(batch=str(i), end=f"2026-01-{i:02d}", forecast=100, net=net)
            for i, net in enumerate(nets, 1)]


@pytest.mark.parametrize("nets, level, hits", [
    ([], "unknown", 0),
    ([80, 120], "unknown", 2),
    ([80, 100, 120], "medium", 3),
    ([79, 121, 100], "low", 1),
    ([100] * 4, "medium", 4),
    ([100] * 4 + [-1], "medium", 4),
    ([0, 0] + [100] * 5, "high", 5),
    ([100] * 5 + [0, -1], "low", 3),
])
def test_recent_unique_batches(nets, level, hits):
    rows = history(*nets)
    result = trust(rows[::-1] + rows)
    assert result["reason"]
    assert result == dict(level=level, reason=result["reason"], hits=hits,
                          count=min(5, len(nets)))


def test_tied_cutoff_does_not_favor_hits():
    rows = history(100, 0, 100, 100, 100, 100)
    rows[0]["end"] = rows[1]["end"]
    assert trust(rows) == trust(rows[::-1])
    assert trust(rows)["hits"] == 4


@pytest.mark.parametrize("change", [
    {"end": "2026-02-01"}, {"net": 99}, {"forecast": 101},
    {"end": "2026-02-30"}, {"end": "20260101"}, {"batch": " "},
    {"forecast": 0}, {"forecast": True}, {"net": 100.0}, {"status": "hold"},
])
def test_invalid_or_conflicting_history_even_before_cutoff(change):
    rows = history(*([100] * 6))
    result = trust(rows + [dict(rows[0], **change)])
    assert result["level"] == "unknown"
    assert result["count"] == result["hits"] == 0

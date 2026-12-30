from tasks.native_finance.windows209 import windows


def _row(start, end, revision, sold=1):
    return dict(start=start, end=end, revision=revision, sold=sold,
                store="7100", sku="42", source="synthetic")


def test_last_submitted_revision_preserves_metadata_and_leap_day():
    first = _row("2024-02-26", "2024-02-29", "z")
    latest = _row("2024-03-01", "2024-03-07", "b")
    fixed = dict(first, revision="a", sold=0, source="corrected")
    result = windows([latest, first, fixed, fixed], latest["end"])
    assert result == [fixed, latest]
    assert result[0] is not fixed and first["sold"] == 1


def test_gap_and_exact_anchor():
    a = _row("2025-01-01", "2025-01-07", "a")
    b = _row("2025-01-09", "2025-01-15", "b")
    c = _row("2025-01-16", "2025-01-22", "c")
    assert windows([c, a, b], c["end"]) == [b, c]
    assert windows([a, b, c], a["end"]) == [a]
    assert windows([a, b], "2025-01-14") == []
    assert windows([], a["end"]) == []


def test_overlap_or_conflict_even_if_later_corrected():
    a = _row("2025-01-01", "2025-01-07", "a")
    b = _row("2025-01-07", "2025-01-14", "b")
    assert windows([a, b], b["end"]) == []
    assert windows([a, dict(b, start=a["start"])], b["end"]) == []
    assert windows([a, dict(a, sold=2), dict(a, revision="c")], a["end"]) == []
    assert windows([a, dict(a, source="other")], a["end"]) == []


def test_invalid_or_mixed_history():
    a = _row("2025-01-01", "2025-01-07", "a")
    b = _row("2025-01-08", "2025-01-14", "b")
    for changes in ({"sku": "43"}, {"store": "11"}, {"revision": "a"},
                    {"start": "2025-01-15"}, {"start": "2025-02-30"},
                    {"sold": True}, {"sold": -1}, {"revision": ""}):
        assert windows([a, dict(b, **changes)], b["end"]) == []
    assert windows([a], "20250107") == []

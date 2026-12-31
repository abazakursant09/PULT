import pytest

from tasks.native_finance.queue218 import queue


def row(status, amount=None, case=None, ref="r"):
    return dict(status=status, outstanding=amount, case=case, ref=ref)


def test_order_and_open_total_without_mutating_input():
    rows = [row("closed", 0, "c"), row("hold", 800), row("open", 10, "a"),
            row("review"), row("open", 90, "b"), row("open", 10, "d")]
    before = [item.copy() for item in rows]
    assert queue(rows) == dict(
        items=[before[i] for i in (4, 2, 5, 1, 3, 0)], total=110,
        counts=dict(open=3, closed=1, hold=1, review=1),
    )
    assert rows == before


def test_unknown_open_amount_prevents_partial_total():
    rows = [row("open"), row("review"), row("open", 12)]
    result = queue(rows)
    assert result["total"] is None
    assert result["items"] == [rows[2], rows[0], rows[1]]


def test_only_closed_is_zero():
    assert queue([row("closed", 0), row("closed")])["total"] == 0
    assert queue([])["total"] is None
    assert queue([row("hold"), row("closed", 0)])["total"] is None
    assert queue([row("review", 7)])["total"] is None


def test_duplicate_case_across_statuses():
    with pytest.raises(ValueError):
        queue([row("open", 10, "A"), row("closed", 0, "A")])
    assert queue([row("open", 4, ""), row("open", 5, "")])["total"] == 9


@pytest.mark.parametrize("bad", [
    row("open", True), row("open", -1), row("hold", 1.5),
    row("review", "5"), row("closed", 1), row("other"),
])
def test_invalid_rows(bad):
    with pytest.raises(ValueError):
        queue([bad])

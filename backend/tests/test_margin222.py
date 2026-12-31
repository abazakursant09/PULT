import pytest

from tasks.native_finance.margin222 import margin


@pytest.mark.parametrize("before,cost,after,turned", [
    (100, 99, 1, False),
    (100, 100, 0, False),
    (100, 101, -1, True),
    (0, 1, -1, False),
    (-20, 10, -30, False),
    (0, 0, 0, False),
    (123, 0, 123, False),
])
def test_subtract_once_and_flag_only_positive_to_negative(before, cost, after, turned):
    result = margin(before, cost)
    assert result["after"] == after
    assert result["turned"] is turned
    assert result["note"]


@pytest.mark.parametrize("unknown", [None, True, False, 0.0, "0"])
def test_unknown_is_not_zero(unknown):
    for result in (margin(unknown, 10), margin(10, unknown)):
        assert result["after"] is None
        assert result["turned"] is False
        assert "Не подтвержд" in result["note"]


def test_negative_cost_is_not_a_credit():
    result = margin(10, -1)
    assert result["after"] is None and result["turned"] is False

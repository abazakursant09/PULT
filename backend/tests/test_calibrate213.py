import pytest

from tasks.native_finance.calibrate213 import calibrate


def history():
    return [
        {"batch": "a", "forecast": 3, "net": 2},
        {"batch": "b", "forecast": 100, "net": 10},
        {"batch": "c", "forecast": 5, "net": 9},
    ]


def test_exact_floor_and_lower_median():
    rows = history()
    assert calibrate(rows, 10**20) == 2 * 10**20 // 3
    assert calibrate(rows, 0) == 0
    rows.append({"batch": "d", "forecast": 10, "net": 9})
    assert calibrate(rows[::-1], 100) == 66


@pytest.mark.parametrize("net, expected", [(-1, 0), (500, 101)])
def test_bounds(net, expected):
    rows = [dict(row, net=net) for row in history()]
    assert calibrate(rows, 101) == expected


@pytest.mark.parametrize("forecast", [True, -1, 1.0, "100", None])
def test_invalid_forecast(forecast):
    assert calibrate(history(), forecast) is None


def test_requires_list_of_three_unique_batches():
    rows = history()
    for invalid in (None, tuple(rows), [], rows[:2], rows + [None],
                    rows + [rows[0]], rows + [dict(rows[0], net=1)]):
        assert calibrate(invalid, 100) is None


@pytest.mark.parametrize("changes", [
    {"batch": " "}, {"batch": 1}, {"batch": " a "},
    {"forecast": 0}, {"forecast": -1}, {"forecast": True},
    {"net": False}, {"net": 1.5}, {"net": "2"}, {"closed": False},
])
def test_invalid_extra_row_refuses_whole_sample(changes):
    extra = {"batch": "d", "forecast": 10, "net": 8, **changes}
    assert calibrate(history() + [extra], 100) is None

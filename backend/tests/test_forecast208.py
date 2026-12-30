import pytest

from tasks.native_finance.forecast208 import forecast


def test_full_availability_and_ceiling():
    assert forecast(1, 7, 7) == 5
    assert forecast(7, 7, 7) == 30
    assert forecast(3, 10, 10, 7) == 3
    assert forecast(0, 7, 7) == 0
    assert forecast(10**18 + 1, 30, 30) == 10**18 + 1


@pytest.mark.parametrize("args", [
    (1, 6, 6), (0, 7, 6), (1, 7, 8), (1, 0, 0),
    (None, 7, 7), (1, None, 7), (1, 7, None), (1, 7, 7, None),
    (-1, 7, 7), (1, 7, 7, 0), (1, 7, 7, -1),
    (True, 7, 7), (1, 7.5, 7.5), (1, 7, "7"), (1, 7, 7, True),
])
def test_hold(args):
    assert forecast(*args) is None

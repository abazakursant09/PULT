import pytest

from tasks.native_finance.scenario222 import scenario


@pytest.mark.parametrize("avoidable,units,prevented,expense,expected", [
    (101, 3, 2, 10, 57),
    (101, 3, 3, 10, 91),
    (100, 4, 1, 40, -15),
    (100, 4, 0, 10, -10),
    (0, 4, 2, 0, 0),
    (10**25 + 1, 2, 1, 1, 5 * 10**24 - 1),
])
def test_net_floors_once_and_preserves_losses(avoidable, units, prevented, expense, expected):
    result = scenario(avoidable, units, prevented, expense)
    assert type(result["net"]) is int
    assert result["net"] == expected
    assert result["note"]


@pytest.mark.parametrize("index", range(4))
@pytest.mark.parametrize("invalid", [None, -1, True, 1.0, "1"])
def test_no_guessing_or_coercion(index, invalid):
    args = [100, 3, 1, 0]
    args[index] = invalid
    result = scenario(*args)
    assert result["net"] is None
    assert result["note"]


@pytest.mark.parametrize("units,prevented", [(0, 0), (2, 3)])
def test_impossible_unit_counts(units, prevented):
    assert scenario(100, units, prevented, 0)["net"] is None

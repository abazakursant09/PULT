import pytest

from tasks.native_finance.claim224 import claim


@pytest.mark.parametrize("loss,eligible,received,expected", [
    (100, 150, 30, 70),
    (150, 100, 30, 70),
    (100, 100, 0, 100),
    (100, 150, 100, 0),
    (150, 100, 120, 0),
    (0, 100, 0, 0),
    (100, 0, 0, 0),
    (10**25 + 1, 10**26, 10**25, 1),
])
def test_cap_before_settlement(loss, eligible, received, expected):
    result = claim(loss, eligible, received)
    assert type(result["amount"]) is int
    assert result["amount"] == expected
    assert result["note"]


@pytest.mark.parametrize("index", range(3))
@pytest.mark.parametrize("invalid", [None, -1, False, 1.0, "1"])
def test_no_assumptions_or_coercion(index, invalid):
    args = [100, 80, 10]
    args[index] = invalid
    result = claim(*args)
    assert result["amount"] is None
    assert result["note"]

import pytest

from tasks.native_finance.cash206 import cash


@pytest.mark.parametrize("free,reserve,settled,committed,available,released", [
    (10001, 2000, 3000, 1000, 7001, 3000),
    (10001, 5000, 9000, 5000, 1, 1),
    (10000, 5000, 9000, 5000, 0, 0),
    (9999, 5000, 9000, 5000, 0, 0),
    (100, 0, 0, 0, 100, 0),
    (0, 0, 0, 0, 0, 0),
])
def test_settled_is_not_added_again(free, reserve, settled, committed, available, released):
    assert cash(free, reserve, settled, committed) == {"available": available, "released": released}


@pytest.mark.parametrize("index", range(4))
@pytest.mark.parametrize("invalid", [None, -1, True, False, 1.0, "1"])
def test_strict_kopecks(index, invalid):
    args = [100, 10, 20, 30]
    args[index] = invalid
    assert cash(*args) is None

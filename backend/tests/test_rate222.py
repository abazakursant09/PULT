import pytest

from tasks.native_finance.rate222 import rate


@pytest.mark.parametrize("counts,expected", [
    ((30, 3, 100, 5), (1000, 500, True)),
    ((100, 5, 30, 3), (500, 1000, False)),
    ((60, 6, 30, 3), (1000, 1000, False)),
    ((30, 30, 30, 0), (10000, 0, True)),
    ((32, 1, 30, 0), (313, 0, True)),
    ((30000, 1, 30000, 0), (0, 0, True)),
])
def test_exact_comparison_and_rounded_display(counts, expected):
    result = rate(*counts)
    assert set(result) == {"bps", "baseBps", "alert", "note"}
    assert (result["bps"], result["baseBps"], result["alert"]) == expected
    assert result["note"]


@pytest.mark.parametrize("sold,base", [(29, 30), (30, 29), (1, 1)])
def test_small_cohort_displays_rates_without_alert(sold, base):
    result = rate(sold, sold, base, 0)
    assert result["bps"] == 10000 and result["baseBps"] == 0
    assert result["alert"] is False and "30" in result["note"]


@pytest.mark.parametrize("sold,returned", [
    (0, 0), (-1, 0), (30, -1), (30, 31), (None, 0), (30, None),
    (True, 0), (30, False), ("30", 0), (30, 1.0),
])
def test_invalid_side_is_not_imputed(sold, returned):
    current = rate(sold, returned, 40, 2)
    base = rate(40, 2, sold, returned)
    assert current["bps"] is base["baseBps"] is None
    assert current["baseBps"] == base["bps"] == 500
    assert current["alert"] is base["alert"] is False
    assert current["note"] and base["note"]

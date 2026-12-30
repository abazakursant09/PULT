import pytest

from tasks.native_finance.rating213 import rating


def row(batch, forecast=100, net=100):
    return {"batch": batch, "forecast": forecast, "net": net}


def test_empty():
    assert rating([]) == {
        "count": 0, "mae": None, "label": "Недостаточно данных", "hits": 0,
    }


def test_duplicate_does_not_unlock_rating():
    assert rating([row("a"), row("b", net=0), row("a")]) == {
        "count": 2, "mae": None, "label": "Недостаточно данных", "hits": 1,
    }


def test_inclusive_boundaries_and_signed_loss():
    rows = [row("a", net=80), row("b", net=120), row("c", net=-10)]
    expected = {"count": 3, "mae": 50, "label": "Попаданий в пределах 20%: 2 из 3", "hits": 2}
    assert rating(rows) == rating(rows[::-1] + [row("a", net=80)]) == expected


def test_exact_threshold_and_half_kopeck_rounding():
    result = rating([row("a", 99, 79), row("b", 99, 119), row("c"), row("d", net=102)])
    assert result["hits"] == 2
    assert result["mae"] == 11


@pytest.mark.parametrize("other", [row("a", forecast=101), row("a", net=99)])
def test_conflicting_duplicate(other):
    with pytest.raises(ValueError):
        rating([row("a"), other])


@pytest.mark.parametrize("bad", [
    row(" "), row(1), row("a", 0), row("a", -1), row("a", True),
    row("a", 1.5), row("a", net=False), row("a", net=1.5), {},
])
def test_invalid_row(bad):
    with pytest.raises(ValueError):
        rating([bad])

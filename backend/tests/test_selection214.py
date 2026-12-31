import pytest

from tasks.native_finance.selection214 import selection


BASE = dict(market="ozon", store="shop", sku="001", batch="b",
            start="2024-02-28", deadline="2024-02-29", end="2024-03-01")
PLAN = dict(BASE, index=0)
FAST = dict(kind="fast", net=120, fee=15, qty=2)
MOVE = dict(kind="move", net=90, fee=10, donor="other")


def test_normalize_selected_choice_without_mutation():
    plan = dict(BASE, index=1, forecast=999, fee=99, donor_loss=7, decision="move")
    choices = [MOVE.copy(), FAST.copy()]
    assert selection(plan, choices) == dict(BASE, decision="fast", forecast=120,
                                            fee=15, donor_loss=0)
    assert choices == [MOVE, FAST]
    assert plan == dict(BASE, index=1, forecast=999, fee=99, donor_loss=7, decision="move")


def test_move_requires_explicit_loss_including_zero():
    assert selection(PLAN, [MOVE]) is None
    assert selection(dict(PLAN, donor_loss=0), [MOVE]) == dict(
        BASE, decision="move", forecast=90, fee=10, donor_loss=0)
    assert selection(PLAN, [dict(MOVE, donor_loss=8)]) == dict(
        BASE, decision="move", forecast=90, fee=10, donor_loss=8)


@pytest.mark.parametrize("index", [None, -1, 1, True, False, 0.0, "0"])
def test_invalid_index(index):
    assert selection(dict(PLAN, index=index), [FAST]) is None


@pytest.mark.parametrize("choices", [
    None, {}, [], [None], [dict(FAST, net=0)], [dict(FAST, fee=True)],
    [dict(FAST, kind="wait", donor_loss=0)], [dict(MOVE, donor_loss=-1)],
    [dict(MOVE, donor_loss=False)], [dict(kind="fast", net=1)],
])
def test_invalid_choices(choices):
    assert selection(PLAN, choices) is None


@pytest.mark.parametrize("plan", [
    None, BASE, dict(index=0), dict(PLAN, sku=""), dict(PLAN, deadline="2024-03-02"),
])
def test_invalid_plan(plan):
    assert selection(plan, [FAST]) is None

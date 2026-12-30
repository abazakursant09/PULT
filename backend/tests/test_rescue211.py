from itertools import combinations

from tasks.native_finance.rescue211 import rescue


def option(key, target, fee, net):
    return dict(id=key, target=target, fee=fee, net=net)


def test_combination_beats_greedy_and_fee_is_already_in_net():
    rows = [option("a", "wb", 6, 12), option("b", "wb", 5, 9),
            option("c", "ozon", 5, 9)]
    assert rescue(10, rows) == dict(chosen=["b", "c"], spent=10, net=18)
    assert rescue(100, rows) == dict(chosen=["a", "c"], spent=11, net=21)


def test_zero_budget_free_alternatives_and_skip():
    rows = [option("b", "x", 0, 7), option("a", "x", 0, 7),
            option("c", "y", 0, -3), option("d", "z", 0, 0)]
    assert rescue(0, rows) == rescue(0, rows[::-1]) == dict(chosen=["a"], spent=0, net=7)
    assert rescue(10, []) == dict(chosen=[], spent=0, net=0)


def test_exact_against_exhaustive_search_with_ties():
    rows = [option("a", "x", 3, 5), option("b", "x", 2, 5),
            option("c", "y", 5, 9), option("d", "z", 4, 8),
            option("e", "z", 0, 1), option("f", "w", 1, 2)]
    for budget in range(17):
        best = max((sum(r["net"] for r in group), -sum(r["fee"] for r in group))
                   for n in range(len(rows) + 1) for group in combinations(rows, n)
                   if len({r["target"] for r in group}) == n
                   and sum(r["fee"] for r in group) <= budget)
        result = rescue(budget, rows)
        assert result == rescue(budget, rows[::-1])
        selected = [r for r in rows if r["id"] in result["chosen"]]
        assert len({r["target"] for r in selected}) == len(result["chosen"])
        assert (result["net"], -result["spent"]) == best
        assert sum(r["fee"] for r in selected) == result["spent"]
        assert sum(r["net"] for r in selected) == result["net"]


def test_invalid_or_over_limits_never_returns_partial_plan():
    row = option("a", "x", 1, 2)
    assert rescue(True, []) is None and rescue(-1, []) is None
    assert rescue(5, [row, dict(row, target="y")]) is None
    for patch in (dict(id=""), dict(target=" "), dict(fee=-1), dict(net=True), dict(fee=1.0)):
        assert rescue(5, [dict(row, **patch)]) is None
    assert rescue(2**16, [option(str(i), str(i), 2**i, 2**i) for i in range(16)]) is None
    assert rescue(1000, [option(str(i), str(i), 1, 1) for i in range(600)]) is None

from tasks.native_finance.compare225 import compare


def offer(name, total, good, price=10):
    return dict(supplier=name, total=total, good=good, price=price)


def test_full_cost_beats_lower_price_and_only_gap_is_floored():
    rows = [offer("В", 900, 2), offer("Б", 205, 2, 5), offer("А", 302, 3)]
    result = compare(rows)
    assert result["winner"] == "А" and result["saving"] == 1
    assert result["note"] and compare(rows[::-1]) == result


def test_subkopeck_difference_is_not_a_tie():
    n = 10**18
    result = compare([offer("А", n + 1, 3), offer("Б", n, 3)])
    assert result["winner"] == "Б" and result["saving"] == 0


def test_equal_best_costs_have_no_winner():
    result = compare([offer("А", 30, 2), offer("Б", 45, 3), offer("В", 90, 1)])
    assert result["winner"] is result["saving"] is None and result["note"]


def test_incomplete_or_ambiguous_comparison():
    a, b = offer("А", 100, 2), offer("Б", 120, 2)
    for rows in (None, [], [a], [a, a], [a, None], [a, b, dict(b, supplier="В", good=0)]):
        assert compare(rows)["winner"] is None
    for field in b:
        for value in (None, True, -1, 1.5):
            result = compare([a, dict(b, **{field: value})])
            assert result["winner"] is result["saving"] is None

from tasks.native_finance.allocate227 import allocate


TERMS = {"a": dict(minimum=0, freight=30, free=None),
         "b": dict(minimum=0, freight=0, free=None)}
X = dict(product="x", supplier="a", goods=40, packing=5, value=90, extra="keep")
Y = dict(X, product="y")


def test_shared_freight_beats_individually_cheaper_alternatives():
    groups = [[dict(c, supplier="b", goods=60), c] for c in (X, Y)]
    result = allocate(groups, TERMS, 120)
    assert result["selected"] == [X, Y] and result["cost"] == 120
    assert allocate(groups, TERMS, 119)["selected"] == [groups[0][0]]


def test_minimum_and_free_threshold_count_merchandise_only():
    for minimum, free, expected in ((80, 80, 90), (81, 80, 0), (80, 81, 0), (80, None, 0)):
        terms = {"a": dict(minimum=minimum, freight=30, free=free)}
        result = allocate([[X], [Y]], terms, 90)
        assert result["cost"] == expected
        assert result["selected"] == ([X, Y] if expected else [])


def test_unprofitable_addition_can_unlock_free_freight():
    terms = {"a": dict(minimum=0, freight=30, free=50)}
    filler = dict(Y, goods=10, packing=0, value=1)
    result = allocate([[X], [filler]], terms, 75)
    assert result["selected"] == [X, filler] and result["cost"] == 55


def test_skip_break_even_and_prefer_cheaper_then_first_for_equal_gain():
    cheap = dict(X, supplier="b", value=60)
    tied = dict(cheap, extra="second")
    assert allocate([[X, cheap, tied]], TERMS, 75)["selected"] == [cheap]
    for groups in ([], [[]], [[dict(X, value=75)]]):
        result = allocate(groups, TERMS, 75)
        assert result["selected"] == [] and result["cost"] == 0 and result["note"]


def test_distinct_suppliers_pay_separate_freight():
    terms = dict(TERMS, b=TERMS["a"])
    groups = [[X], [dict(Y, supplier="b")]]
    assert allocate(groups, terms, 150)["cost"] == 150
    assert allocate(groups, terms, 149)["cost"] == 75


def test_invalid_or_oversized_search_returns_no_partial_plan():
    for groups, terms, budget in (
        ([[X], [X]], TERMS, 500), ([[X, Y]], TERMS, 500), ([[X]], {}, 500),
        ([[X]], TERMS, True), ([[X]], TERMS, -1), ([[X]], {"a": dict(minimum=0, freight=0)}, 500),
        ([[X, dict(X, value=None)]], TERMS, 500), ([[dict(X, goods=-1)]], TERMS, 500),
        ([[dict(X, product=str(i))] for i in range(30)], TERMS, 500),
    ):
        result = allocate(groups, terms, budget)
        assert result["selected"] == [] and result["cost"] is None and result["note"]

from tasks.native_finance.follow207 import follow


KEY = dict(market="ozon", store="123", sku="001", start="2024-02-01",
           end="2024-02-29", qty=3, price=12501)
PLAN = dict(KEY, now=503, later=499)
FIRST = dict(KEY, revision="r1", complete=True, net=500)
SECOND = dict(FIRST, revision="r2", net=495)


def test_repeat_and_correction_replace_not_add():
    assert follow(PLAN, [FIRST, dict(FIRST)]) == dict(
        status="initial", revision="r1", repeats=1, delta=1, variance=-3)
    result = follow(PLAN, [FIRST, SECOND, FIRST])
    assert result == dict(status="corrected", revision="r2", repeats=1, delta=-4, variance=-8)
    assert follow(PLAN, [SECOND, FIRST, SECOND]) == result
    same = follow(PLAN, [FIRST, SECOND, dict(SECOND, revision="r3")])
    assert same["status"] == "unchanged" and same["delta"] == -4


def test_gap_and_recovery():
    third = dict(SECOND, revision="r3", net=501)
    assert follow(PLAN, [SECOND]) == dict(status="hold", reason="gap", missing="r1")
    assert follow(PLAN, [FIRST, third]) == dict(status="hold", reason="gap", missing="r2")
    assert follow(PLAN, [FIRST, third, SECOND])["delta"] == 2
    assert follow(PLAN, [dict(FIRST, revision="1"), dict(SECOND, revision="2")])["variance"] == -8


def test_uncertain_history_hides_amounts():
    assert follow(PLAN, [])["status"] == "hold"
    for patch in (dict(revision="r1"), dict(revision="r02"), dict(revision="2"),
                  dict(revision="hash"), dict(store="456"), dict(market="yandex"),
                  dict(sku="1"), dict(end="2024-02-28"), dict(complete=False),
                  dict(price=12500), dict(qty=2), dict(net=None)):
        result = follow(PLAN, [FIRST, dict(SECOND, **patch)])
        assert result["status"] == "hold"
        assert "delta" not in result and "variance" not in result

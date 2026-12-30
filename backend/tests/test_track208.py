from tasks.native_finance.track208 import track


KEY = dict(market="ozon", store="123", sku="001", batch="007",
           start="2024-02-01", end="2024-02-29", qty=3)
PLAN = dict(KEY, gain=101, buy=500)
FIRST = dict(KEY, revision="r1", complete=True, revenue=2000, net=302)
SECOND = dict(FIRST, revision="r2", net=-20)


def test_latest_net_not_revenue_or_sum():
    for market in ("wildberries", "ozon", "yandex"):
        plan = dict(PLAN, market=market)
        a, b = dict(FIRST, market=market), dict(SECOND, market=market)
        assert track(plan, [a])["variance"] == -1
        expected = dict(status="ok", forecast=303, net=-20, variance=-323,
                        repeats=1, revision="r2")
        assert track(plan, [a, b, a]) == track(plan, [b, a, b]) == expected
    assert track(PLAN, [dict(FIRST, revision="1", net=0)])["variance"] == -303


def test_strict_scope_and_full_quantity():
    for field, value in (("market", "wildberries"), ("store", "124"), ("sku", "1"),
                         ("batch", "7"), ("start", "2024-02-02"), ("end", "2024-02-28"),
                         ("qty", 2), ("qty", 3.0)):
        result = track(PLAN, [FIRST, dict(SECOND, **{field: value})])
        assert result == dict(status="hold", reason="mismatch", field=field)


def test_no_stale_result_on_missing_or_conflicting_proof():
    revenue_only = {k: v for k, v in SECOND.items() if k != "net"}
    for last in (revenue_only, dict(SECOND, net=True), dict(SECOND, complete=1),
                 dict(SECOND, complete=False), dict(SECOND, revision="r1"),
                 dict(SECOND, revision="2"), dict(SECOND, revision="r02")):
        result = track(PLAN, [FIRST, last])
        assert result["status"] == "hold"
        assert not {"net", "forecast", "variance"} & result.keys()
    third = dict(SECOND, revision="r3", net=400)
    assert track(PLAN, [FIRST, third]) == dict(status="hold", reason="gap", missing="r2")
    assert track(PLAN, [FIRST, third, SECOND])["variance"] == 97


def test_invalid_plan_or_no_facts():
    assert track(PLAN, [])["status"] == "hold"
    for change in (dict(batch=""), dict(start="2024-03-01"), dict(end="2024-02-30"),
                   dict(qty=True), dict(gain=None), dict(gain=0)):
        assert track(dict(PLAN, **change), [dict(FIRST, **change)])["status"] == "hold"

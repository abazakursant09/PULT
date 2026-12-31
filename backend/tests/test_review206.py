from tasks.native_finance.review206 import review


KEY = dict(market="ozon", store="123", sku="001", start="2024-02-01",
           end="2024-02-29", qty=3, price=12501)
PLAN = dict(KEY, now=503, later=499)
FACT = dict(KEY, net=500, revision="r1", complete=True)


def test_whole_lot_not_unit_amounts():
    for market in ("wildberries", "ozon", "yandex"):
        assert review(dict(PLAN, market=market), dict(FACT, market=market)) == {
            "delta": 1, "variance": -3}
    assert review(dict(PLAN, now=-15, later=0), dict(FACT, net=-15)) == {
        "delta": -15, "variance": 0}


def test_no_partial_or_approximate_match():
    for field, value in (("market", "yandex"), ("store", "124"), ("sku", "1"),
                         ("start", "2024-02-02"), ("end", "2024-02-28"),
                         ("qty", 2), ("price", 12500), ("price", 12501.0),
                         ("revision", " "), ("complete", 1), ("complete", False)):
        assert review(PLAN, dict(FACT, **{field: value})) is None
    for record in (PLAN, FACT):
        for field in record:
            missing = {k: v for k, v in record.items() if k != field}
            pair = (missing, FACT) if record is PLAN else (PLAN, missing)
            assert review(*pair) is None


def test_invalid_even_if_equal():
    for field, value in (("market", "other"), ("sku", ""), ("store", " 123"),
                         ("start", "2024-03-01"), ("end", "2024-02-30"),
                         ("start", "20240201"), ("qty", True), ("qty", 0),
                         ("price", -1), ("now", False), ("later", None), ("net", 500.0)):
        change = {field: value}
        assert review(dict(PLAN, **change), dict(FACT, **change)) is None

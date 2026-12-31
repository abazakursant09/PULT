from tasks.native_finance.proof214 import proof


SCOPE = dict(market="ozon", store="12", sku="001", batch="007")
PLAN = dict(SCOPE, start="2024-02-27", deadline="2024-02-29")
ROW = dict(SCOPE, available="2024-02-28", complete=True)


def test_arrival_only_inclusive_and_replay_safe():
    for market in ("ozon", "wildberries", "yandex"):
        for day in (PLAN["start"], ROW["available"], PLAN["deadline"]):
            row = dict(ROW, market=market, available=day)
            assert proof(dict(PLAN, market=market), [row, dict(row)]) == "confirmed"
    assert proof(PLAN, [dict(ROW, available="2024-03-01")]) == "late"
    assert proof(PLAN, [dict(ROW, available="2024-02-26")]) == "missing"


def test_exact_scope():
    others = [dict(ROW, available="2024-03-01", **{k: v}) for k, v in
              dict(market="yandex", store="012", sku="1", batch="7").items()]
    assert proof(PLAN, others) == "missing"
    assert proof(PLAN, others + [ROW]) == "confirmed"


def test_conflicting_arrival_or_completion():
    for other in (dict(ROW, available=PLAN["start"]), dict(ROW, available="2024-03-01"),
                  dict(ROW, complete=False)):
        assert proof(PLAN, [ROW, other]) == proof(PLAN, [other, ROW]) == "conflict"


def test_missing_or_invalid_evidence():
    for rows in (None, [], [None], [SCOPE], [dict(ROW, complete=1)], [dict(ROW, complete=False)]):
        assert proof(PLAN, rows) == "missing"
    for value in (None, 42, "20240228", "2024-02-30", "2024-02-28T00:00:00"):
        assert proof(PLAN, [dict(ROW, available=value)]) == "missing"
    for change in (dict(start="bad"), dict(deadline="2024-02-26"), dict(batch="")):
        assert proof(dict(PLAN, **change), [ROW]) == "missing"

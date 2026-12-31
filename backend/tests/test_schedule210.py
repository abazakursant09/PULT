from tasks.native_finance.schedule210 import schedule


def line(**changes):
    return dict(market="ozon", store="001", sku="A", order="2026-03-02",
                qty=3, cost=101, reason="Пополнение") | changes


def test_sorted_days_unit_cost_and_duplicate():
    a = line()
    b = line(sku="B", cost=250, qty=2)
    earlier = line(order="2026-02-28")
    result = schedule([b, a, earlier, dict(a), dict(a, reason="Повтор")])
    assert result == dict(dated=[
        dict(date="2026-02-28", lines=[earlier], spent=303),
        dict(date="2026-03-02", lines=[a, b], spent=803),
    ], hold=[])


def test_same_sku_different_stores_and_markets_have_independent_budgets():
    rows = [line(), line(store="002", qty=1), line(market="yandex", qty=2),
            line(market="wildberries", qty=4)]
    result = schedule(rows)
    assert result == schedule(rows[::-1])
    assert not result["hold"]
    assert sorted(g["spent"] for g in result["dated"]) == [101, 202, 303, 404]
    assert all(len(g["lines"]) == 1 for g in result["dated"])


def test_conflict_blocks_all_versions_only_for_that_position():
    for other in (line(qty=2), line(cost=102), line(qty=True), line(cost=None)):
        a = line()
        good = line(sku="B")
        result = schedule([a, other, dict(a), good])
        assert result["dated"] == [dict(date=good["order"], lines=[good], spent=303)]
        assert len(result["hold"]) == 2
        assert all(r["sku"] == "A" and "Расходятся" in r["reason"] for r in result["hold"])
        assert a["reason"] == "Пополнение"


def test_missing_and_invalid_inputs_are_not_funded():
    missing = line(order=None, reason="Нет срока поставки")
    result = schedule([missing, line(order="2026-02-29"), line(store=" "),
                       line(sku="B", qty=0), line(sku="C", cost=-1)])
    assert result["dated"] == []
    assert len(result["hold"]) == 5
    assert result["hold"][0] == missing
    assert schedule([]) == dict(dated=[], hold=[])

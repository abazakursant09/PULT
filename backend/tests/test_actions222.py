from tasks.native_finance.actions222 import actions


def row(sku, total, **changes):
    base = dict(sku=sku, alert=False, turned=False, top="Логистика",
                net=100, total=total, blocked=False)
    return {**base, **changes}


def test_priority_and_stable_copies():
    rows = [row("a", 100), row("b", None, net=-9000), row("c", 300),
            row("d", 100, alert=True), row("e", 100, turned=True, net=-10),
            row("f", 9999, blocked=True), row("g", 100)]
    before = [r.copy() for r in rows]
    result = actions(rows)
    assert [r["sku"] for r in result] == list("cdagebf")
    assert rows == before
    for item in result:
        original = next(r for r in rows if r["sku"] == item["sku"])
        assert item is not original
        assert item == {**original, "action": item["action"]}
        assert "эконом" not in item["action"].lower()
    assert "закупки" in result[4]["action"]
    assert "тариф" in result[1]["action"]


def test_conflict_overrides_flags_and_unverified_category():
    item, = actions([row("a", 500, blocked=True, alert=True, turned=True)])
    assert "противоречивые" in item["action"]
    assert "Логистика" not in item["action"]


def test_missing_facts_are_not_inferred():
    result = actions([row("a", None), row("b", 10, top=None), row("c", 20, net=None)])
    assert "выручку" in result[1]["action"]
    assert "по статьям" in result[0]["action"]
    assert "итог не подтверждён" in result[2]["action"]
    assert result[2]["total"] is None
    assert actions([]) == []

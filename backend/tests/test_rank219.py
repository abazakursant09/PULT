from tasks.native_finance.rank219 import rank


def row(ref, status, outstanding=None):
    return dict(status=status, missing=None, paid=None, outstanding=outstanding,
                qty=1, sku="S", order="O", ref=ref, reason=None)


def test_stable_priority_and_russian_actions():
    items = [row("c", "closed", 0), row("r", "review"), row("a", "open", 50),
             row("h", "hold"), row("b", "open", 120), row("d", "open", 50)]
    result = rank(items)
    assert [item["ref"] for item in result] == ["b", "a", "d", "r", "h", "c"]
    assert all("выплату" in item["action"] for item in result[:3])
    assert "Сверить" in result[3]["action"]
    assert "подтверждения" in result[4]["action"]
    assert result[5]["action"] == "Действий не требуется."


def test_unknown_balance_is_not_inferred_and_input_is_unchanged():
    unknown = dict(row("u", "open"), missing=500, paid=100)
    items = [unknown, row("c", "closed", 0), row("k", "open", 1)]
    before = [item.copy() for item in items]
    result = rank(items)
    assert items == before
    assert [item["ref"] for item in result] == ["k", "u", "c"]
    assert result[1]["outstanding"] is None
    assert "Уточнить" in result[1]["action"]
    for copy, original in zip(result, (items[2], items[0], items[1])):
        assert copy is not original
        assert copy == {**original, "action": copy["action"]}


def test_empty():
    assert rank([]) == []

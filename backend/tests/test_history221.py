from tasks.native_finance.history221 import history


OLD = dict(address="apr:1:5", id="op1", order="001", sku="A", qty=2, amount=350,
           auto220={"complete": True})
NOW = dict(OLD, address="may:1:8", auto220=None)


def test_repeat_and_unrelated_rows_do_not_import_history():
    repeat = dict(NOW, address=OLD["address"], ref="Файл 2, лист 1, строка 5")
    other = dict(NOW, id="op2", sku="B")
    assert history([OLD, OLD], [repeat, other]) == [repeat, other]
    assert history([OLD], []) == []


def test_pair_is_only_a_hint_and_current_evidence_is_preserved():
    second = dict(NOW, id="op2", auto220={"complete": False})
    rows = history([OLD], [NOW, second])
    for row, original in zip(rows, [NOW, second], strict=True):
        assert "закрытие" in row.pop("historyNote")
        assert row == original
    assert NOW["auto220"] is None and "historyNote" not in second
    assert OLD["auto220"] == {"complete": True}


def test_id_conflict_takes_priority_over_pair_even_with_multiple_prior_rows():
    for key, value in (("order", "002"), ("sku", "B"), ("amount", 351), ("qty", 1)):
        changed = dict(NOW, **{key: value})
        row, = history([OLD, dict(changed, id="other")], [changed])
        assert "операции" in row.pop("historyHold")
        assert row == changed


def test_missing_keys_are_not_identifiers():
    for field in ("order", "sku", "address"):
        old = dict(OLD, id=None, **{field: None})
        now = dict(NOW, id=None, amount=100, **{field: None})
        assert history([old], [now]) == [now]
    row, = history([dict(OLD, id=None)], [dict(NOW, id=None, qty=1)])
    assert row["historyNote"] and "historyHold" not in row

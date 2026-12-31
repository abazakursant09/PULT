from tasks.native_finance.audit221 import audit


KEY = ("01", "002")
PAY = dict(order="01", sku="002", kind="payment", value=150, id="p", ref="pay:1")
REV = dict(PAY, kind="reversal", value=50, id="r", parent="p", ref="rev:1")
OTHER = dict(PAY, order="02", id="q", ref="pay:2")


def test_clean_payments_and_explicit_reversals_in_any_order():
    assert audit([]) == {}
    assert audit([PAY, OTHER, dict(PAY, kind="stock", id="s", value=1)]) == {}
    assert audit([REV, PAY, OTHER]) == {}
    assert audit([REV, dict(REV, id="r2", value=100, ref="rev:2"), PAY]) == {}


def test_no_guessing_parent_even_with_one_equal_payment():
    no_parent = {k: v for k, v in REV.items() if k != "parent"}
    for reversal in (no_parent, dict(REV, parent=" "), dict(REV, parent="unknown"),
                     dict(REV, parent="r"), dict(REV, parent="s")):
        result = audit([dict(PAY, value=50), reversal, OTHER, dict(PAY, kind="stock", id="s")])
        assert set(result) == {KEY} and "сторно" in result[KEY]
    assert set(audit([REV])) == {KEY}


def test_excess_is_cumulative_per_payment_not_order_total():
    extra = dict(PAY, id="extra", value=500)
    result = audit([REV, extra, dict(REV, id="r2", value=101), PAY, OTHER])
    assert set(result) == {KEY} and "превышает" in result[KEY]


def test_repeated_ids_and_cross_pair_parent_block_all_affected_pairs():
    assert set(audit([PAY, PAY, OTHER])) == {KEY}
    assert set(audit([PAY, REV, dict(REV, ref="copy"), OTHER])) == {KEY}
    assert set(audit([PAY, dict(OTHER, id="p")])) == {KEY, ("02", "002")}
    assert set(audit([PAY, OTHER, dict(REV, sku="2")])) == {KEY, ("01", "2")}
    assert set(audit([PAY, OTHER, dict(REV, parent="q")])) == {KEY, ("02", "002")}


def test_invalid_evidence_never_supplies_an_amount():
    for change in (dict(id=None), dict(ref=""), dict(value=True), dict(value=1.0),
                   dict(value=0), dict(value=-1), dict(value=None)):
        assert set(audit([dict(PAY, **change), OTHER])) == {KEY}
        assert set(audit([PAY, dict(REV, **change), OTHER])) == {KEY}

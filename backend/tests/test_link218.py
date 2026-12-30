from tasks.native_finance.link218 import link


def loss(key):
    return dict(kind="loss", id=key, case=key, amount=500, sku="001",
                parent=None, ref="sheet:" + key, label="loss")


A, B, C = map(loss, "ABC")
PAY = dict(A, kind="payment", id="p", sku=None, ref="sheet:4", label="payment")
REV = dict(A, kind="reversal", id="r", parent="p", ref="sheet:5", label="reversal")


def test_order_independent_links_and_ref_only_duplicates():
    rows = [REV, PAY, A, dict(PAY, ref="other"), dict(A, ref="copy"), B]
    assert link(rows) == dict(groups=[[REV, PAY, A], [B]], review=[])
    assert link([]) == dict(groups=[], review=[])


def test_no_inference_from_amount_or_sku():
    orphan = dict(PAY, case=None, sku="001")
    assert link([A, B, orphan]) == dict(groups=[[A], [B]], review=[orphan])
    assert link([PAY, REV]) == dict(groups=[], review=[PAY, REV])


def test_bad_operation_isolates_its_whole_case():
    for change in (dict(kind="review"), dict(id=None), dict(sku="1"),
                   dict(amount=True), dict(amount=0), dict(ref=""), dict(kind="loss")):
        bad = dict(PAY, **change)
        assert link([A, bad, B]) == dict(groups=[[B]], review=[A, bad])
    for key in PAY:
        bad = {k: v for k, v in PAY.items() if k != key}
        affected = [bad] if key == "case" else [A, bad]
        assert link([A, bad])["review"] == affected


def test_conflicting_id_blocks_every_version_and_dependent_reversal():
    other = dict(PAY, case="B", ref="other")
    rows = [A, PAY, B, other, REV]
    assert link(rows + [C]) == dict(groups=[[C]], review=rows)
    for change in (dict(label="different"), dict(amount=501), dict(sku="001")):
        rows = [A, PAY, dict(PAY, **change)]
        assert link(rows) == dict(groups=[], review=rows)


def test_reversal_needs_payment_in_same_case():
    for parent in (None, "unknown", "A", "r"):
        rows = [A, PAY, dict(REV, parent=parent)]
        assert link(rows) == dict(groups=[], review=rows)
    rows = [A, PAY, B, dict(REV, case="B")]
    assert link(rows + [C]) == dict(groups=[[C]], review=rows)

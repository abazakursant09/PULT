from tasks.native_finance.demand227 import demand


ROW = dict(market="ozon", store="01", sku="001", product="A", unit="шт", qty=2)


def test_unique_local_scopes_keep_original_parts():
    parts = [ROW, dict(ROW, market="yandex"), dict(ROW, store="1"), dict(ROW, sku="1")]
    assert demand([ROW.copy(), *parts]) == [
        dict(product="A", unit="шт", qty=8, parts=parts)
    ]


def test_product_and_unit_are_separate_group_keys():
    pack = dict(ROW, sku="002", unit="уп", qty=3)
    other = dict(ROW, sku="003", product="B", qty=0)
    assert demand([ROW, pack, other]) == [
        dict(product="A", unit="шт", qty=2, parts=[ROW]),
        dict(product="A", unit="уп", qty=3, parts=[pack]),
        dict(product="B", unit="шт", qty=0, parts=[other]),
    ]
    assert demand([]) == []


def test_conflicting_local_scope_rejects_whole_input():
    for change in (dict(qty=3), dict(product="B"), dict(unit="уп")):
        assert demand([ROW, dict(ROW, **change)]) is None


def test_reject_invalid_rows_and_quantities():
    assert demand(None) is None
    assert demand([ROW, None]) is None
    for field in ROW:
        assert demand([{k: v for k, v in ROW.items() if k != field}]) is None
    for qty in (None, True, False, "2", 2.0, -1):
        assert demand([dict(ROW, qty=qty)]) is None
    for field in ("market", "store", "sku", "product", "unit"):
        assert demand([dict(ROW, **{field: " "})]) is None

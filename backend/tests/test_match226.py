from tasks.native_finance.match226 import match


SCOPE = ("ozon", "7100", "001", "шт")
LINK = dict(supplier="A", article="Ab-01", unit="шт", market="ozon", store="7100", sku="001")
QUOTE = dict(supplier="A", article="Ab-01", unit="шт", price=1200, minimum=1, ref="Лист 1, строка 2")


def test_exact_scope_and_case_without_fallback():
    for field, value in dict(market="Ozon", store="07100", sku="1", unit="ШТ",
                             supplier="a", article="ab-01").items():
        other = dict(LINK, **{field: value})
        assert match([QUOTE], [other], *SCOPE) == []
    rows = [dict(QUOTE, supplier="a"), dict(QUOTE, article="ab-01"), dict(QUOTE, unit="ШТ")]
    assert match(rows, [LINK], *SCOPE) == []
    assert match([QUOTE], [], *SCOPE) == []


def test_separate_tiers_and_suppliers_preserve_input_order():
    bulk = dict(QUOTE, minimum=10, price=1000, ref="Лист 1, строка 3")
    rows = [bulk, dict(QUOTE, supplier="B", price=900), QUOTE]
    links = [LINK, dict(LINK, supplier="B"), dict(LINK, store="7200", sku="002"),
             dict(LINK, market="yandex", sku="002"), dict(LINK, unit="кг", sku="002")]
    assert match(rows, links, *SCOPE) == rows


def test_duplicate_or_conflicting_targets_and_prices():
    for other in (LINK.copy(), dict(LINK, sku="002")):
        assert match([QUOTE], [LINK, other], *SCOPE) is None
        assert match([QUOTE], [other, LINK], *SCOPE) is None
    for other in (QUOTE.copy(), dict(QUOTE, ref="Другая строка"), dict(QUOTE, price=1199)):
        assert match([QUOTE, other], [LINK], *SCOPE) is None


def test_invalid_quote_and_missing_inputs():
    for field in ("price", "minimum"):
        for value in (None, True, 0, -1, 1.0, "1"):
            assert match([dict(QUOTE, **{field: value})], [LINK], *SCOPE) is None
    assert match([dict(QUOTE, ref=" ")], [LINK], *SCOPE) is None
    assert match(None, [LINK], *SCOPE) is None
    assert match([QUOTE], None, *SCOPE) is None
    assert match([QUOTE], [LINK], "ozon", "", "001", "шт") is None

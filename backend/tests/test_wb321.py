from tasks.native_finance.wb321 import extract
from test_economy12 import wb_case
from test_selfservice import read


def test_wb_admitted_xlsx_goods_expenses_difference_sources_and_limits():
    view = read("wildberries", wb_case(), shop="7100")
    item = view["itemAudit"]["items"][0]
    card = next(r for r in extract(view) if r["sku"] == item["sku"])
    assert set(card) == {"sku", "title", "detail", "action", "amount", "status"}
    assert card["status"] in ("fact", "check")
    assert sum(item["fees"].values()) == 2600
    assert card["amount"] == item["amount"] - item["delivery"] - 2600
    assert type(card["amount"]) is int
    for text in ("Комиссия WB уже учтена", "Логистика", "Хранение", "Обработка / приёмка",
                 "Разница", "не прибыль", item["period"]):
        assert text in card["detail"]
    for section in ("skuBasis", "skuLogistics"):
        row = next(r for r in view[section]["rows"] if r["sku"] == card["sku"])
        assert row["refs"][0] in card["detail"]
    assert "себестоимость" in card["action"]


def test_wb_unmatched_storage_is_not_charged_to_sku():
    view = read("wildberries", wb_case(mismatch=True), shop="7100")
    item = view["itemAudit"]["items"][0]
    card = next(r for r in extract(view) if r["sku"] == item["sku"])
    assert card["status"] == "check"
    assert "Хранение:" not in card["detail"]
    assert card["amount"] == item["amount"] - item["delivery"] - sum(item["fees"].values())


def test_wb_missing_logistics_and_duplicates():
    view = read("wildberries", wb_case(), shop="7100")
    row = view["skuBasis"]["rows"][0]
    view["skuLogistics"] = None
    card = extract(view)[0]
    assert card["amount"] is None and card["status"] == "check"
    assert row["realization"] in card["detail"] and "Srid" in card["action"]
    view["skuBasis"]["rows"] = [row, row.copy()]
    held, = extract(view)
    assert held["status"] == "hold" and held["amount"] is None
    assert extract(dict(view, intake={"market": "ozon"})) == []


def test_wb_no_detail_no_amount():
    card, = extract({"intake": {"market": "wildberries"}})
    assert card["sku"] == "" and card["status"] == "hold" and card["amount"] is None


def _large_view():
    period = "2026-02-02/2026-02-08"
    goods, freight, items = [], [], []
    for i in range(1, 162):
        sku = str(i)
        goods.append(dict(sku=sku, realization="100,00 ₽", refs=[f"WB № 1, строка {i}"]))
        freight.append(dict(sku=sku, status="reduced", before="100,00 ₽", after="90,00 ₽",
                            drag="10,00 ₽", refs=[f"WB № 2, строка {i}"]))
        items.append(dict(sku=sku, period=period, amount=10000, delivery=1000,
                          fees={"Хранение": i}, limited=False))
    return dict(intake={"market": "wildberries"}, skuBasis=dict(period=period, rows=goods),
                skuLogistics=dict(period=period, rows=freight), itemAudit=dict(items=items))


def test_all_skus_in_basis_order_even_when_audit_is_truncated():
    view = _large_view()
    view["skuLogistics"]["rows"].reverse()
    cards = extract(view)
    assert [r["sku"] for r in cards] == [str(i) for i in range(1, 162)]
    assert cards[-1]["amount"] == 9000 - 161
    view["itemAudit"]["items"] = view["itemAudit"]["items"][:100]
    cards = extract(view)
    assert len(cards) == 161 and cards[99]["amount"] == 8900
    assert cards[-1]["status"] == "check" and cards[-1]["amount"] == 9000
    assert "хранение" in cards[-1]["action"]


def test_late_duplicate_in_any_source_blocks_only_affected_skus():
    for section, key in (("skuBasis", "rows"), ("skuLogistics", "rows"), ("itemAudit", "items")):
        view = _large_view()
        source = view[section][key]
        source.extend([source[0].copy(), source[150].copy()])
        cards = extract(view)
        assert len(cards) == 161
        assert [(r["sku"], r["amount"]) for r in cards if r["status"] == "hold"] == [
            ("1", None), ("151", None)]
        assert cards[-1]["amount"] == 8839


def test_tail_conflicts_do_not_fall_back_to_a_partial_balance():
    view = _large_view()
    view["itemAudit"]["items"][150]["amount"] += 1
    view["itemAudit"]["items"][151]["delivery"] += 1
    view["itemAudit"]["items"][152]["period"] = "2026-01-26/2026-02-01"
    view["skuLogistics"]["rows"][153]["after"] = "91,00 ₽"
    view["skuLogistics"]["rows"][154].update(forward="9,00 ₽", reverse="2,00 ₽")
    view["itemAudit"]["items"][155]["fees"]["Хранение"] = 2**54
    cards = extract(view)
    assert all(r["status"] == "hold" and r["amount"] is None for r in cards[150:156])
    assert cards[156]["amount"] == 8843

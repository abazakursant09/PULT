"""Synthetic Ozon previews: check work by operation count, not wall time."""
from tasks.native_finance import ozon326, source350


def _view():
    docs = [dict(month=month, result=[]) for month in ("2026-07-01", "2026-08-01")]
    items = []
    for i in range(1000):
        sku = f"{999 - i:04}"
        pair = []
        for j, doc in enumerate(docs):
            sales, delivery = 10000 + i + 300 * j, 200 + 50 * j
            pair.append(dict(sales=sales, qty=1, fee=0, delivery=delivery, ads=0))
            doc["result"].extend([
                [1, "Сумма реализации", sku, 1, sales, 2 * i + 4],
                [2, "Логистика", sku, 0, -delivery, 2 * i + 5],
            ])
        items.append(dict(sku=sku, direct=True, pair=pair))
    return dict(intake=dict(market="ozon"), comparison=dict(bookedSku=items, reference388=docs))


def test_1000_skus_order_tail_and_label_work(monkeypatch):
    view = _view()
    original = ozon326.booking_field
    calls = []

    def counted(label):
        calls.append(label)
        return original(label)

    monkeypatch.setattr(ozon326, "booking_field", counted)
    cards = source350.project("ozon", view)
    assert len(calls) <= 4  # two labels per document, not 4,000 lookups
    assert len(cards) == 4001 and cards[-1]["sku"] == "" and cards[-1]["status"] == "hold"
    for i in range(1000):
        block = cards[4 * i:4 * i + 4]
        assert [r["sku"] for r in block] == [f"{999 - i:04}"] * 4
        assert [r["amount"] for r in block] == [10300 + i, 250, 10050 + i, 250]
        assert [r["status"] for r in block] == ["fact", "fact", "fact", "check"]
    assert cards[-3]["detail"] == "112,99 ₽ − 2,50 ₽ = 110,49 ₽. Это не чистая прибыль."
    for doc in view["comparison"]["reference388"]:
        doc["result"].reverse()
    assert source350.project("ozon", view) == cards


def test_late_duplicates_isolate_conflicts_and_preserve_tail():
    view = _view()
    comparison = view["comparison"]
    items = comparison["bookedSku"]
    items.append(items[0].copy())
    lines = comparison["reference388"][1]["result"]
    lines.append(lines[-3].copy())
    cards = source350.project("ozon", view)
    assert len(cards) == 4001 - 2 * 3
    assert [(r["sku"], r["amount"]) for r in cards if r["status"] == "hold"] == [
        ("0999", None), ("0001", None), ("", None)]
    assert [r["amount"] for r in cards[-5:-1]] == [11299, 250, 11049, 250]

    comparison["skuIssues"] = ["Неполная сверка"]
    partial = source350.project("ozon", view)
    assert len(partial) == 2000
    assert [(r["sku"], r["amount"]) for r in partial[-4:]] == [
        ("0001", 11298), ("0000", 11299), ("0000", -250), ("", None)]

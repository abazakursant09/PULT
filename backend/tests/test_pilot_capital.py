from copy import deepcopy

import pytest

from tasks.native_finance.pilot_capital import sections


def demo(alias):
    market, margin = {"wb": ("Вайлдберриз", 400), "ozon": ("Озон", 200),
                      "ym": ("Яндекс Маркет", 20)}[alias]
    source = "Синтетика · " + market + " · "
    return dict(
        market=alias,
        terms={"A": dict(margin=margin, source=source + "карточка себестоимости А")},
        batches=[
            dict(id="Весна-1", sku="A", closed="2026-05-10", invested=5000,
                 netReceipts=4901, source=source + "журнал партий, запись 1"),
            dict(id="Весна-2", sku="A", closed="2026-05-24", invested=6000,
                 netReceipts=6805, source=source + "журнал партий, запись 2")],
        cash=dict(opening=5000, reserve=800, complete=True, source=source + "остаток и резерв магазина",
                  events=[
                      dict(id="1", date="2026-06-02", amount=6000, label="Выплата площадки",
                           source=source + "график выплат, запись 1"),
                      dict(id="2", date="2026-06-02", amount=-1501, label="Аренда склада",
                           source=source + "график аренды, запись 2"),
                      dict(id="3", date="2026-06-05", amount=-3900, label="Оплата упаковки прошлой партии",
                           source=source + "график платежей, запись 3")]))


def preview():
    rows = [dict(market=m, sku="A", localSku=m+"-01", expected=7, available=1, inbound=1,
                 need=5, qty=q, worstError=2, spend=str(s), effect=str(e), reason="Сверьте партию.",
                 source="Синтетика · склад " + m)
            for m, q, s, e in [("wb", 4, 4200, 1400), ("ozon", 2, 2000, 400), ("ym", 0, 0, 0)]]
    return dict(ownerPlan=dict(asOf="2026-05-31", rows=rows))


@pytest.mark.parametrize("alias,miss,stress", [("wb", "4,00 ₽", "10,00 ₽"),
                                              ("ozon", "6,00 ₽", "4,00 ₽"),
                                              ("ym", "1,00 ₽", None)])
def test_scope(alias, miss, stress):
    p, e = preview(), demo(alias)
    before = deepcopy((p, e))
    result = sections(p, e)
    assert (p, e) == before
    for s in result:
        assert s["key"].startswith("capital-")
        assert all(isinstance(s[k], str) and s[k] for k in ("title", "note", "period", "action"))
        for line in s["lines"]:
            assert line["label"] and line["amount"].endswith(" ₽") and line["detail"]
            assert all("Синтетика" in ref for ref in line["refs"]) and line["refs"]
    shortage, history, risk, roi, cash, gap = [s["lines"] for s in result]
    assert len(shortage) == 1 and shortage[0]["amount"] == miss
    assert [b["amount"] for b in history] == ["-0,99 ₽", "8,05 ₽"]
    if stress:
        assert risk[0]["amount"] == stress
        assert roi[0]["amount"] == ("14,00 ₽" if alias == "wb" else "4,00 ₽")
    else:
        assert risk == roi == []
    if alias == "wb":
        assert cash[-1]["amount"] == "13,99 ₽"
        assert [g["amount"] for g in gap] == ["7,01 ₽", "46,01 ₽"]
        assert "2026-06-02" in gap[0]["detail"] and "15,01 ₽" in gap[0]["detail"]


def test_missing():
    assert not sections({"ownerPlan": {"hold": "Стоп"}}, demo("wb"))[0]["lines"]
    assert not any(s["lines"] for s in sections(preview(), {}))
    e = demo("wb")
    e["batches"] *= 2
    e["cash"]["events"] *= 2
    del e["terms"]["A"]["margin"]
    assert not any(s["lines"] for s in sections(preview(), e))


def test_incomplete_calendar():
    e = demo("wb")
    e["cash"]["complete"] = False
    result = sections(preview(), e)
    assert result[0]["lines"] and all(not s["lines"] for s in result[-2:])

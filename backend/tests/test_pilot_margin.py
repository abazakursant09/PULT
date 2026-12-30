from copy import deepcopy

import pytest

from tasks.native_finance.pilot_margin import ARTICLES, sections


PREVIEW = {"intake": {"periods": ["2026-04-01/2026-04-30", "2026-05-01/2026-05-31"]}}


def demo(alias):
    market = {"wb": "Вайлдберриз", "ozon": "Озон", "ym": "Яндекс Маркет"}[alias]
    products, rows = {}, []
    for sku, group, unit, cost in [
        ("Кружка", "Посуда", "штука", 4000),
        ("Варежки", "Аксессуары", "пара", 12000),
        ("Набор тарелок", "Посуда", "комплект", 5000),
    ]:
        net = unit == "пара"
        controls = []
        products[sku] = dict(group=group, unit=unit, controls=controls,
                             basis="после комиссии" if net else "до комиссии")
        for i in (0, 1):
            prefix = f"Синтетика · {market} · {sku} · " + ("сейчас" if i else "ранее")
            control = {}
            controls.append(control)
            refund = i and unit == "штука"
            for article, amount in zip(ARTICLES, (24002 if i else 20000,
                                                  -10000 if refund else 0, 1000, 2000, -100)):
                oid = f"{sku}-{i}-{article}"
                control[article] = dict(ids=[oid] if amount else [], total=amount,
                                        source=prefix+" · сверка R4")
                if not amount:
                    continue
                row = dict(id=oid, sku=sku, period=i, article=article, amount=amount,
                           source=prefix+" · "+article)
                if article == "Продажи":
                    row.update(qty=2, price=amount//2, cost=cost+i*100,
                               costSource=prefix+" · ввод продавца за единицу")
                if article == "Возвраты":
                    row.update(qty=1, sale=sku+"-0-Продажи")
                rows.append(row)
    return dict(products=products, rows=rows, comparable=True)


def report(data):
    return {s["key"]: s for s in sections(PREVIEW, data)}


@pytest.mark.parametrize("alias", ["wb", "ozon", "ym"])
def test_demo(alias):
    data = demo(alias)
    original = deepcopy(data)
    out = report(data)
    assert data == original
    assert len(out) == 10
    for s in out.values():
        assert all(isinstance(s[k], str) for k in ("key", "title", "period", "note", "action"))
        for line in s["lines"]:
            assert line["detail"] and line["refs"] and line["amount"].endswith(" ₽")
    assert [l["amount"] for l in out["margin-cost-current"]["lines"]] == [
        "42,00 ₽", "242,00 ₽", "102,00 ₽"]
    assert [l["amount"] for l in out["margin-balance"]["lines"]] == [
        "178,04 ₽", "-20,98 ₽", "157,06 ₽"]
    assert out["margin-change"]["lines"][0]["amount"] == "16,04 ₽"
    data["rows"].append(data["rows"][0].copy())
    assert report(data) == out


@pytest.mark.parametrize("issue", ["missing", "extra", "conflict", "cent", "zero", "sale",
                                   "over", "basis", "period", "duplicate", "price"])
def test_hold(issue):
    data = demo("wb")
    rows = data["rows"]
    product = data["products"]["Кружка"]
    controls = product["controls"]
    refund = next(r for r in rows if r["article"] == "Возвраты")
    if issue == "missing":
        rows.pop()
    elif issue == "extra":
        rows.append(dict(rows[0], id="новая"))
    elif issue == "conflict":
        rows.append(dict(rows[0], cost=1))
    elif issue == "cent":
        controls[1]["Логистика"]["total"] += 1
    elif issue == "zero":
        del controls[0]["Возвраты"]
    elif issue == "sale":
        refund["sale"] = "Варежки-0-Продажи"
    elif issue == "over":
        refund.update(qty=3, amount=-30000)
        controls[1]["Возвраты"]["total"] = -30000
    elif issue == "basis":
        del product["basis"]
    elif issue == "period":
        data["comparable"] = False
    elif issue == "duplicate":
        controls[0]["Продажи"]["ids"].append(rows[0]["id"])
    else:
        refund["amount"] = controls[1]["Возвраты"]["total"] = -12001
    assert not report(data)["margin-hold"]["lines"]


def test_optional():
    data = demo("ym")
    del data["rows"][4]["cost"]
    out = report(data)
    assert not out["margin-change"]["lines"]
    assert not out["margin-cost-current"]["lines"]
    assert out["margin-sku-current"]["lines"][0]["amount"] == "111,02 ₽"
    assert not sections(PREVIEW, {})[0]["lines"]
    assert not sections({"intake": {"periods": PREVIEW["intake"]["periods"][:1]*2}}, data)[0]["lines"]

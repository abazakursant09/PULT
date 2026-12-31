from copy import deepcopy

import pytest

from tasks.native_finance.pilot_impact import sections


def demo(alias):
    market, spend, price, qty, cost = {
        "wb": ("Вайлдберриз", 7000, 12000, 8, 7500),
        "ozon": ("Озон", 17000, 11000, 7, 8500),
        "ym": ("Яндекс Маркет", 12000, 11500, 5, 10300),
    }[alias]
    sku = alias + "-01"

    def ref(title):
        return f"Синтетика · {market} · {title}"

    def record(title, **kw):
        return dict(verified=True, source=ref(title), **kw)

    rows = [record(f"Маршрут №{i}", id=str(i), sku=sku, sale=f"П-{i}",
                   returned=i < 3, direct=1200, back=800 if i < 3 else 0, reversal=100,
                   reason="Повреждение упаковки", reasonSource=ref(f"Акт №{i}"),
                   measure="Усилить углы коробки и сравнить долю повреждений.")
            for i in range(1, 4)]
    purchases = [record(f"Выкуп №{i}", id=str(i), charge=f"Р-{i}",
                        revenue=7500, expenses=2000, cost=2500) for i in range(4)]
    campaign = record("Реестр рекламы", id="Весенний показ", spend=spend, control=spend,
                      purchases=purchases, cutoff="31.05.2026", controlSource=ref("Сверка рекламы"))

    def part(title, net):
        return record(title, gross=net + 100, reversal=100, control=net)

    seller, platform, fee = {"wb": (3000, 4000, 400), "ozon": (0, 4000, 0),
                             "ym": (1500, 2000, 800)}[alias]
    discount = record("Сверка скидки", sku=sku, base=20000, paid=20000-seller-platform,
                      seller=part("Доля продавца", seller), market=part("Доля площадки", platform),
                      fee=part("Участие", fee), compensation="sale")
    old = 12000 if alias == "wb" else 10000
    plan = record("План мая", sku=sku, promo="Май", price=old, qty=8, gross=8*old,
                  commission=8000, delivery=3000, back=0, refunds=0, other=0, support=0)
    fact = record("Закрытие мая", sku=sku, promo="Май", qty=9, gross=9*old,
                  commission=8*old//10, delivery=3200, back=500, refunds=old, other=0,
                  support=0, cutoff="31.05.2026", controlSource=ref("Сверка мая"),
                  credit=8*old, debit=8*old//10+3700, cost=8*cost)
    offer = record("Условия июня", sku=sku, previous="Май", promo="Июнь", qty=qty,
                   price=price, cap=11500 if alias == "ym" else 12500, stock=qty,
                   bps=1000, basis="price", cost=cost, expenses=0, returns=0, support=0,
                   fixed=6000 if alias != "ym" else 750)
    identity = dict(id="Р-1", sku=sku, promo="Июнь", period="Июнь 2026")
    decision = record("Принятое решение", **identity, kind="exclude" if alias == "ym" else "enter",
                      price=price, qty=qty, target=20400 if alias == "wb" else 3800)
    n = 7 if alias == "wb" else 8
    after = record("Закрытие июня", **identity, cutoff="05.07.2026", controlSource=ref("Контроль июня"))
    if alias == "ym":
        after.update(participated=False, operations=0, control=0)
    else:
        after.update(price=price, qty=8, returned=8-n, gross=8*price, refunds=(8-n)*price,
                     commission=n*price//10, delivery=0, back=0, other=6000, support=0,
                     cost=n*cost, credit=n*price, debit=n*price//10+n*cost+6000)
    return dict(period="Май 2026", shipping=record("Сверка маршрутов", rows=rows, total=4900),
                campaigns=[campaign], discount=discount, plan=plan, fact=fact,
                offer=offer, decision=decision, after=after)


def cards(e):
    return {c["key"][7:]: c["lines"] for c in sections({}, e)}


@pytest.mark.parametrize("alias,ad,discount,floor,effect", [
    ("wb", "50", "−34", "91,67", "−33"),
    ("ozon", "−50", "0", "103,98", "14"),
    ("ym", "0", "−23", "116,12", "0"),
])
def test_demo(alias, ad, discount, floor, effect):
    e = demo(alias)
    original = deepcopy(e)
    c = cards(e)
    assert e == original and len(c) == 9 and all(c.values())
    for lines in c.values():
        for row in lines:
            assert row["refs"] and row["detail"] and row["amount"].endswith("₽")
    for key, value in (("sku", "49"), ("repeat", "38"), ("ads", ad),
                       ("discount", discount), ("effect", effect)):
        assert c[key][-1]["amount"] == value + ",00\xa0₽"
    assert c["price"][0]["amount"] == floor + "\xa0₽"


def test_missing_and_conflicts():
    assert not any(cards({}).values())
    e = demo("wb")
    rows = e["shipping"]["rows"]
    rows.append(rows[0].copy())
    assert cards(e) == cards(demo("wb"))
    rows[-1]["direct"] += 1
    e["campaigns"][0]["control"] += 1
    del e["discount"]["seller"]
    e["fact"]["credit"] += 1
    e["after"]["price"] += 1
    c = cards(e)
    assert len(c["discount"]) == 2
    assert not any(v for k, v in c.items() if k != "discount")


def test_cross_campaign_and_exclusion():
    e = demo("ym")
    e["campaigns"].append(dict(e["campaigns"][0], id="Другой показ"))
    e["after"]["operations"] = 2
    assert not cards(e)["ads"] and not cards(e)["effect"]
    assert cards(e)["price"][1]["label"].startswith("Исключить")


def test_floor_and_independent_evidence():
    e = demo("ozon")
    # 10397 − 1040 − 8500 = 857; seven units leave one kopeck uncovered.
    e["offer"]["price"] = 10397
    assert cards(e)["price"][1]["amount"] == "−0,01\xa0₽"
    e["offer"]["price"] += 1
    assert cards(e)["price"][1]["amount"] == "0,06\xa0₽"
    del e["offer"]["returns"]
    del e["shipping"]["rows"][0]["reasonSource"]
    c = cards(e)
    assert not c["price"] and not c["reasons"] and not c["repeat"]
    assert c["plan"] and c["returns"] and c["effect"]

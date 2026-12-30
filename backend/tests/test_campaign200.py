from collections import namedtuple
from dataclasses import replace
from decimal import Decimal as D
from types import SimpleNamespace

import pytest

from tasks.native_finance.campaign200 import compare_campaigns
from tasks.native_finance.campaign_contribution import Campaign, Charge, Position, SkuEvidence
from tasks.native_finance.sku_expense_reconciliation import ARTICLES, Control

Scope = namedtuple("Scope", "market store period sku basis currency")


def fixture(market, key, revenue, spend):
    s = Scope(market, "shop", "2024-01-01/2024-01-31", "one", "net-commission", "RUB")
    cutoff = "2024-02-29"
    pos = Position(s, key, key + "-sale", D(revenue), 3, cutoff, "sales:2")
    op = SimpleNamespace(scope=s, article="ads", key=key + "-ad", amount=D(spend), ref="ads:3")
    controls = tuple(Control(s, a, frozenset([op.key] if a == "ads" else []),
                             op.amount if a == "ads" else D(0), "control:1") for a in ARTICLES)
    group = SkuEvidence(s, frozenset([pos.key]), pos.realized, "orders:4",
                        (pos, pos), (Charge(key, None, op),), controls)
    campaign = Campaign(key, market, s.store, *s.period.split("/"), cutoff, op.amount,
                        "ads:1", frozenset([s.sku]), (group,))
    return campaign, {(key, s, cutoff): (D("30"), "cost:2")}


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_budget_and_cpa(market):
    a, ca = fixture(market, "A", "50.02", "10")
    b, cb = fixture(market, "B", "60", "20")
    result = compare_campaigns(b, a, ca | cb, D("12.34"))
    first, second = result["campaigns"]
    assert first["id"] == "A" and first["retained"] == 3
    assert (first["result"], first["actualCPA"], first["maxCPA"]) == (1002, 333, 667)
    assert (first["testCap"], second["testCap"], result["reserve"]) == (1000, 234, 0)
    assert "не прогноз" in result["note"]


def test_hold_or_reserve():
    a, ca = fixture("ozon", "A", "20", "10")
    b, cb = fixture("ozon", "B", "60", "20")
    costs = ca | cb
    for other in (a, replace(b, store="other"), replace(b, evidence=()),
                  replace(b, spend=D("20.01")), replace(b, cutoff="2024-03-01")):
        assert compare_campaigns(a, other, costs, D(10))["status"] == "hold"
    assert compare_campaigns(a, b, ca, D(10))["status"] == "hold"
    assert compare_campaigns(a, b, costs, D("1.001"))["status"] == "hold"
    result = compare_campaigns(a, b, costs, D(40))
    assert result["reserve"] == 2000
    assert result["campaigns"][1]["maxCPA"] is None
    assert result["campaigns"][1]["testCap"] == 0


def test_equal_returns_do_not_force_a_winner():
    a, ca = fixture("ozon", "A", "45", "10")
    b, cb = fixture("ozon", "B", "60", "20")
    assert compare_campaigns(a, b, ca | cb, D(10))["reserve"] == 1000

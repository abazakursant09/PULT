"""Historical comparison only. Monetary outputs are kopecks."""
from decimal import Decimal
from fractions import Fraction

from .campaign_contribution import Campaign, build_campaign_contribution
from .financial_rules import money
from .sku_expense_reconciliation import _money


def _hold(reason):
    return {"status": "hold", "reason": reason}


def _result_cents(value):
    # R4 exports its verified result only in financial_rules.money format.
    amount = Decimal(value.removesuffix("\xa0₽").replace("\u202f", "")
                     .replace("−", "-").replace(",", "."))
    if not amount.is_finite() or money(amount) != value:
        raise ValueError("Unexpected R4 format")
    return int(amount * 100)


def compare_campaigns(first: Campaign, second: Campaign, costs, budget: Decimal):
    """costs[(campaign_id, Scope, cutoff)] = (retained COGS in RUB, source).
    Supply totals at original sale costs net of verified returns.
    """
    if not _money(budget) or budget < 0:
        return _hold("Укажите неотрицательный лимит в рублях до копейки.")
    pair = (first, second)
    if (len({c.id.strip() for c in pair}) != 2 or
            any(not c.id.strip() or not c.store.strip() for c in pair) or
            len({(c.market, c.store, c.start, c.end, c.cutoff) for c in pair}) != 1):
        return _hold("Нужны разные кампании одного магазина за один период и срез возвратов.")
    # A joint check detects overlapping positions and charges.
    proof = build_campaign_contribution(pair)
    if len(proof) != 2 or any(r["status"] != "verified" for r in proof):
        return _hold("Сверьте расходы и выкупы обеих кампаний после возвратов.")

    rows = []
    for campaign, record in zip(pair, proof):
        units = net = 0
        refs = set(record["refs"])
        scopes = {g.scope.sku: g.scope for g in campaign.evidence}
        for item in record["skus"]:
            key = (campaign.id, scopes[item["sku"]], campaign.cutoff)
            cost, ref = costs.get(key, (None, None))
            if not _money(cost) or cost < 0 or not isinstance(ref, str) or not ref.strip():
                return _hold("Нужна себестоимость оставшихся выкупов каждого SKU.")
            refs.update(item["refs"])
            refs.add(ref)
            units += item["retained"]
            net += _result_cents(item["afterAds"]) - int(cost * 100)
        spend = int(campaign.spend * 100)
        margin = net + spend  # R4 deducted ads once.
        rows.append(dict(id=campaign.id, retained=units, spend=spend, result=net,
                         actualCPA=(2 * spend + units) // (2 * units),
                         maxCPA=margin // units if margin >= 0 else None,
                         testCap=0, refs=sorted(refs)))

    remaining = int(budget * 100)
    rows.sort(key=lambda r: (-Fraction(r["result"], r["spend"]), r["id"]))
    tied = rows[0]["result"] * rows[1]["spend"] == rows[1]["result"] * rows[0]["spend"]
    for row in rows:
        if row["result"] > 0 and not tied:
            row["testCap"] = min(remaining, row["spend"])
            remaining -= row["testCap"]
    return dict(status="verified", period=proof[0]["period"], cutoff=first.cutoff,
                campaigns=rows, reserve=remaining,
                note=("Доходность одинакова, приоритет не определён. " if tied else "") +
                "Лимиты теста по прошлому вкладу на рубль, не прогноз. "
                "Дополнительные продажи и прибыль не доказаны.")

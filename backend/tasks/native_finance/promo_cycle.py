"""Join previous decisions to recomputed receipts, only inside an owned snapshot."""
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field
from . import sku_promo_followup as close, sku_promo_plan_fact as offers
from .verified_offers import _read, _check
from .pilot_report import fingerprint


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, populate_by_name=True)


class Party(Strict):
    market: str
    store: str
    sku: str


class Choice(Party):
    campaign: str
    period: str
    sourceCampaign: str
    sourcePeriod: str
    kind: str
    price: str | None = None
    target: str | None = None
    ref: str


class Alternative(Strict):
    price: str
    retained: int
    ref: str


class Terms(Strict):
    sku: str
    campaign: str
    period: str
    nextStart: str
    nextEnd: str
    refs: list[str]
    pastCost: str
    price: str
    cap: str
    support: str
    unitCost: str
    otherPerBuyout: str
    fixed: str
    commissionBps: int
    feeBase: str
    retained: int
    stock: int
    alternative: Alternative | None = None


class Pool(Strict):
    id: str
    units: int
    reserve: int
    ref: str


class Link(Party):
    poolId: str
    ref: str


class Route(Party):
    id: str
    priorCampaign: str
    priorPeriod: str
    price: str
    cap: str
    support: str
    cost: str
    other: str
    fixed: str
    budgetUse: str
    commissionBps: int
    feeBase: str
    units: int
    base: int
    low: int
    start: str = Field(alias="from")
    end: str
    arrival: str
    fees: list[str]
    ref: str
    afterExclusionRef: str | None = None


class Fee(Strict):
    id: str
    amount: str
    ref: str


class Window(Strict):
    id: str
    start: str = Field(alias="from")
    end: str
    charges: list[Fee]
    ref: str


class Allocation(Window):
    budget: str
    pools: list[Pool]
    links: list[Link]
    options: list[Route] = Field(max_length=16)
    current: list[str]


class Receipt(Party):
    id: str
    batch: str
    received: int
    result: str
    budgetUse: str
    ref: str
    linkRef: str


class Actual(Window):
    rows: list[Receipt]
    routeIds: list[str]
    target: str


def _window(item, market, store, periods):
    plan = _read(offers.Plan,item["plan"])
    s=plan.scope.sku
    _check((s.market,s.store)==(market,store) and s.period in periods)
    return (plan,_read(tuple[offers.Event,...],item["events"]),_read(tuple[offers.Check,...],item["checks"]),
            _read(str,item["cutoff"]),_read(Decimal,item["total"]),_read(str,item["ref"]))


def _follow(item, market, store, periods):
    old = _window(item["origin"],market,store,periods)
    origin = offers.compare_plan_fact(*old)
    frozen = Choice.model_validate(item["frozen"])
    terms = Terms.model_validate(item["terms"])
    _check((market,store,origin["sku"])==(frozen.market,frozen.store,frozen.sku))
    _check((terms.sku,terms.campaign,terms.period)==(origin["sku"],origin["campaign"],origin["period"]))
    _check(frozen.period in periods and frozen.period>origin["period"])
    if frozen.kind == "exclude":
        evidence=_read(close.ExclusionCheck,item["exclusion"])
        outcome=close.verify_exclusion(evidence.scope,evidence)
    else:
        _check(frozen.kind in ("repeat","reprice"))
        outcome=close.executed_promo(*_window(item["actual"],market,store,periods),
                                     _read(tuple[close.SaleEvidence,...],item["sales"]))
    _check(all(outcome[k]==getattr(frozen,k) for k in ("market","store","sku","campaign","period")))
    return dict(origin=origin,originScope=dict(market=market,store=store,sku=origin["sku"],
                campaign=origin["campaign"],period=origin["period"]),terms=terms.model_dump(exclude_none=True),
                frozen=frozen.model_dump(exclude_none=True),outcome=outcome)


def cycle(snapshots, owner, current):
    result, reviews, seen = {}, [], set()
    for (market,store),snapshot in snapshots.items():
        extra=snapshot.get("supplements",{})
        if "cycles" not in extra and "allocation" not in extra:
            continue
        _check(extra["owner"]==owner and extra["binding"]==fingerprint(snapshot["scope"]))
        for item in extra.get("cycles",[]):
            review=_follow(item,market,store,snapshot["scope"][2])
            row=review["frozen"]
            key=tuple(row[k] for k in ("market","store","sku","campaign","period"))
            _check(key not in seen)
            seen.add(key)
            reviews.append(review)
    if reviews:
        result["skuPromoFollowup"]=reviews
    extra=snapshots[current].get("supplements",{})
    if "allocation" in extra:
        _check(extra["sources"]=={m:fingerprint(s["scope"]) for (m,_),s in snapshots.items()})
        plan=Allocation.model_validate(extra["allocation"])
        _check(all((r.market,r.store) in snapshots for r in [*plan.links,*plan.options]))
        result["skuPromoAllocation"]=plan.model_dump(by_alias=True,exclude_none=True)
        if "allocationActual" in extra:
            actual=Actual.model_validate(extra["allocationActual"])
            _check(all((r.market,r.store) in snapshots for r in actual.rows))
            result["skuPromoAllocationActual"]=actual.model_dump(by_alias=True)
    return result

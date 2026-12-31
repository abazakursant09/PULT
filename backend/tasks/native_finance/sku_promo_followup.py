"""Verify the executed sale/return cohort and explicit non-participation controls."""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from .financial_rules import Z, money
from .sku_expense_reconciliation import _money
from .sku_promo_plan_fact import CampaignScope, _day, compare_plan_fact


@dataclass(frozen=True)
class SaleEvidence:
    scope: CampaignScope
    sale: str
    price: Decimal
    unit_cost: Decimal
    ref: str


def _scope(scope):
    return {"market":scope.sku.market,"store":scope.sku.store,"sku":scope.sku.sku,
            "campaign":scope.campaign,"period":scope.sku.period}


def executed_promo(plan, events, checks, cutoff, total, control_ref, sale_proof):
    scope=plan.scope
    def hold(reason):
        return {**_scope(scope),"status":"hold","reason":reason}
    events=tuple(events)
    audit=compare_plan_fact(plan,events,checks,cutoff,total,control_ref)
    if audit["status"]!="verified":
        return hold(audit["action"])
    unique={event.key:event for event in events}
    sales={key:event for key,event in unique.items() if event.kind=="sale"}
    prices={}
    for row in sale_proof:
        if (row.scope!=scope or row.sale not in sales or not row.ref.strip() or not _money(row.price)
                or not _money(row.unit_cost) or row.price<=Z or row.unit_cost<Z or row.sale in prices):
            return hold("Для цены или себестоимости исходной продажи нет однозначного подтверждения.")
        prices[row.sale]=row
    if prices.keys()!=sales.keys():
        return hold("Не подтверждена себестоимость или фактическая цена каждой исходной продажи.")
    returned={key:0 for key in sales}
    for event in unique.values():
        if event.kind=="return":
            returned[event.original]+=event.units
    units=sum(sale.units-returned[key] for key,sale in sales.items())
    cost=sum(((sale.units-returned[key])*prices[key].unit_cost for key,sale in sales.items()),Z)
    return {**_scope(scope),"status":"executed","cutoff":cutoff,"result":money(total-cost),
            "prices":[money(price) for price in sorted({p.price for p in prices.values()})],
            "retained":units,
            "refs":list(dict.fromkeys([control_ref,*(e.ref for e in events),*(p.ref for p in prices.values())]))}


@dataclass(frozen=True)
class ExclusionCheck:
    scope: CampaignScope
    cutoff: str
    membership: str
    registry_complete: bool
    ledger_complete: bool
    charge_keys: frozenset[str]
    actual_keys: frozenset[str]
    promo_count: int
    charge_total: Decimal
    membership_ref: str
    charge_ref: str


def verify_exclusion(scope, proof):
    out={**_scope(scope),"status":"hold"}
    start,end,cutoff=map(_day,(scope.start,scope.end,proof.cutoff))
    if (proof.scope!=scope or not (start and end and cutoff and start<=end<=cutoff<date.today())
            or scope.sku.period!=f"{scope.start}/{scope.end}" or not proof.membership_ref.strip()
            or not proof.charge_ref.strip() or proof.membership_ref==proof.charge_ref
            or proof.registry_complete is not True or proof.ledger_complete is not True):
        return {**out,"reason":"Нужны полный реестр участия и отдельный контроль начислений того же SKU, акции и периода."}
    if (proof.membership!="excluded" or type(proof.promo_count) is not int or proof.promo_count!=0
            or proof.charge_keys or proof.actual_keys or not _money(proof.charge_total) or proof.charge_total!=Z):
        return {**out,"reason":"Найдены участие или строки начислений по SKU. Даже нулевое нетто не доказывает отсутствие списаний."}
    return {**out,"status":"excluded","cutoff":proof.cutoff,"charge":money(Z),
            "refs":[proof.membership_ref,proof.charge_ref]}

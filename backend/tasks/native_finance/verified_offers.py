"""Adapt operator-only, digest-bound evidence. Never accept decisions from XLSX or a browser."""
from dataclasses import fields, is_dataclass
from decimal import Decimal
import re
from typing import get_args, get_origin

from . import campaign_contribution as ads, sku_discount_effect as discounts
from . import sku_expense_reconciliation as expenses, sku_promo_plan_fact as offers
from .pilot_report import fingerprint


def _check(ok):
    if not ok:
        raise ValueError("Проверьте привязку операций к магазину и периоду.")


def _read(kind, value):
    if is_dataclass(kind):
        _check(type(value) is dict and value.keys() <= {f.name for f in fields(kind)})
        return kind(**{f.name: _read(f.type, value[f.name]) for f in fields(kind) if f.name in value})
    origin = get_origin(kind)
    if origin in (tuple, frozenset):
        _check(type(value) is list)
        result = origin(_read(get_args(kind)[0], v) for v in value)
        _check(len(result) == len(value))
        return result
    if kind == (str | None):
        _check(value is None or type(value) is str)
    elif kind is Decimal:
        _check(type(value) in (str, int) and re.fullmatch(r"-?\d{1,14}(?:\.\d{1,2})?", str(value)))
        return Decimal(value)
    else:
        _check(type(value) is kind)
    return value


def project(binding, owner, extra):
    """Atomic: a wrong scope rejects the whole optional set, not the native preview."""
    market, store, periods, _ = binding
    _check(extra['binding'] == fingerprint(binding) and extra['owner'] == owner)
    proof = extra['evidence']
    _check(type(proof) is dict and proof.keys() <= {'campaigns','discounts','promotions'})
    campaigns = _read(tuple[ads.Campaign, ...], proof.get('campaigns', []))
    for c in campaigns:
        _check((c.market,c.store) == (market,store) and f'{c.start}/{c.end}' in periods)
    result = {}
    if campaigns:
        result['campaignContribution'] = ads.build_campaign_contribution(campaigns)
    seen = set()
    for item in proof.get('discounts', []):
        base = _read(discounts.Basis, item['base'])
        scope = base.scope
        _check((scope.market,scope.store) == (market,store) and scope.period in periods)
        key = (scope.sku,scope.period)
        _check(key not in seen)
        seen.add(key)
        row = discounts.discount_effect(base, _read(tuple[discounts.Funding,...],item['funding']),
            _read(tuple[discounts.Check,...],item['checks']), _read(tuple[expenses.Operation,...],item['operations']),
            _read(tuple[expenses.Control,...],item['controls']))
        result.setdefault('skuDiscountEffect',[]).append(row)
    for item in proof.get('promotions', []):
        plan = _read(offers.Plan,item['plan'])
        scope = plan.scope.sku
        _check((scope.market,scope.store) == (market,store) and scope.period in periods)
        key = (scope.sku,scope.period,plan.scope.campaign)
        _check(key not in seen)
        seen.add(key)
        row = offers.compare_plan_fact(plan,_read(tuple[offers.Event,...],item['events']),
            _read(tuple[offers.Check,...],item['checks']),_read(str,item['cutoff']),
            _read(Decimal,item['total']),_read(str,item['ref']))
        result.setdefault('skuPromoPlanFact',[]).append(row)
        if "terms" in item:
            from .promo_cycle import Terms
            terms = Terms.model_validate(item["terms"])
            _check((terms.sku,terms.period,terms.campaign)==key)
            result.setdefault("skuPromoTerms",[]).append(terms.model_dump(exclude_none=True))
    return result

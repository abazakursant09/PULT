"""Offline planning only. Shared source inventory in SKU units; all money in kopecks."""
from dataclasses import dataclass
from fractions import Fraction


@dataclass(frozen=True)
class Offer:
    market: str
    sku: str
    pack: int
    minimum: int
    demand: int  # incremental units after available and in-transit stock
    unit: int  # capital per purchased unit
    margin: int  # contribution after all variable costs per sold unit
    fixed: int  # one-time additional dispatch cost
    evidence: str


def allocate(offers, inventory, budget, reserve):
    """Conservative greedy scenario, not a global optimum. Never exceed net demand."""
    def natural(x):
        return type(x) is int and x >= 0

    if not natural(budget) or not natural(reserve) or reserve > budget:
        raise ValueError("Проверьте бюджет и резерв")
    free = dict(inventory)
    if not all(natural(v) for v in free.values()):
        raise ValueError("Не подтверждён доступный запас")
    lines = {}
    for o in offers:
        key = (o.market, o.sku)
        if (key in lines or o.market not in ('wb','ozon','ym') or not isinstance(o.sku,str)
                or not o.sku.strip() or o.sku != o.sku.strip() or o.sku not in free
                or not isinstance(o.evidence,str) or not o.evidence.strip()
                or not all(natural(x) and x for x in (o.pack, o.minimum, o.unit))
                or not natural(o.demand) or not natural(o.fixed) or type(o.margin) is not int):
            raise ValueError("Нужны однозначные SKU, спрос, упаковка, минимум, расходы и источник")
        lines[key] = o
    cash = budget - reserve
    selected = {}
    while True:
        candidates = []
        for key,o in lines.items():
            if key in selected or o.margin <= 0 or cash <= o.fixed:
                continue
            cap = min(o.demand, free[o.sku], (cash-o.fixed)//o.unit)
            qty = cap//o.pack*o.pack
            effect = qty*o.margin-o.fixed
            if qty >= o.minimum and effect > 0:
                spend = qty*o.unit+o.fixed
                candidates.append((-Fraction(effect,spend),-effect,key,qty,spend))
        if not candidates:
            break
        _,negative,key,qty,spend = min(candidates)
        selected[key] = dict(units=qty,spend=spend,effect=-negative,source=lines[key].evidence)
        free[key[1]] -= qty
        cash -= spend
    return dict(plan=selected,remaining=free,unallocated=cash,reserve=reserve,
                effect=sum(r["effect"] for r in selected.values()))

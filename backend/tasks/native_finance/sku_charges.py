"""Source-attested signed charges, separate from a potentially incomplete revenue basis."""
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal as D
import re

from .financial_rules import money


KINDS = ("Комиссия", "Логистика", "Реклама")


@dataclass(frozen=True)
class Charge:
    sku: str
    category: str
    signed: D  # negative debits, positive credits
    row: int | str
    posting: str | None = None


@dataclass(frozen=True)
class Ledger:
    source: str
    rows: tuple[Charge, ...] = ()
    uncovered: int = 0


def key(value):
    return str(value) if value is not None and re.fullmatch(r"[\w.-]{1,128}", str(value), re.UNICODE) else None


def attested(sku, posting, products, shipment_products, *, sku_only=False):
    if sku not in products:
        return False
    if posting is None:
        return sku_only
    return sku in shipment_products.get(posting, ())


def summarize(first, second, *, sku=None, note, periods=("", ""), excluded=(), comparable=True):
    amounts = []
    for ledger in (first, second):
        mapped = defaultdict(list)
        if ledger:
            for row in ledger.rows:
                mapped[(row.sku, row.category)].append(row)
        amounts.append(mapped)
    if sku is None:
        common = amounts[0].keys() & amounts[1].keys() if comparable else set()
        found = [(sum(t.signed for t in amounts[0][k])-sum(t.signed for t in amounts[1][k]), k)
                 for k in common if k[1] not in excluded]
        more = [(d,k) for d,k in found if d > 0]
        if more:
            _, (sku, _) = min(more,key=lambda v:(-v[0],v[1]))
        elif len({s for mapped in amounts for s,_ in mapped}) == 1:
            sku = next(s for mapped in amounts for s,_ in mapped)
    components = []
    for category in KINDS:
        if category in excluded:
            continue
        out = []
        for ledger, mapped in zip((first, second),amounts,strict=True):
            rows = mapped.get((sku, category), [])
            if not rows:
                out.append(None)
                continue
            debits = -sum((r.signed for r in rows if r.signed < 0),D(0))
            credits = sum((r.signed for r in rows if r.signed > 0),D(0))
            indices = sorted(r.row for r in rows)
            source = f"{ledger.source}, строки " + ", ".join(map(str,indices[:4]))
            if len(indices) > 4:
                source += f" и ещё {len(indices)-4}"
            out.append((debits-credits, dict(amount=money(debits-credits), debits=money(debits),
                        credits=money(credits), source=source,
                        linked=sum(r.posting is not None for r in rows), skuOnly=sum(r.posting is None for r in rows))))
        delta = out[1][0]-out[0][0] if comparable and all(out) else None
        components.append(dict(category=category, before=out[0][1] if out[0] else None, after=out[1][1] if out[1] else None,
                               difference=money(delta, True) if delta is not None else None))
    uncovered = sum(x.uncovered for x in (first, second) if x)
    if not comparable:
        note += " Разница между несоседними периодами не рассчитана."
    return dict(sku=sku, beforePeriod=periods[0], afterPeriod=periods[1], components=components, note=note,
                uncovered=uncovered, excluded=list(excluded))

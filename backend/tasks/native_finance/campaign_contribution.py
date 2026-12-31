"""Campaign attribution on independently verified positions, using the R4 expense bridge."""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from .financial_rules import Z, money
from .sku_expense_reconciliation import Control, Operation, Scope, _money, reconcile_expenses


@dataclass(frozen=True)
class Position:
    scope: Scope
    campaign: str
    key: str
    realized: Decimal  # net of linked returns
    units: int          # after linked returns as of cutoff
    cutoff: str
    ref: str


@dataclass(frozen=True)
class Charge:
    campaign: str
    position: str | None  # non-ad expenses require a verified position
    operation: Operation


@dataclass(frozen=True)
class SkuEvidence:
    scope: Scope
    expected_positions: frozenset[str]
    position_total: Decimal
    position_ref: str
    positions: tuple[Position, ...]
    charges: tuple[Charge, ...]
    controls: tuple[Control, ...]


@dataclass(frozen=True)
class Campaign:
    id: str
    market: str
    store: str
    start: str
    end: str
    cutoff: str
    spend: Decimal
    spend_ref: str
    expected_skus: frozenset[str]
    evidence: tuple[SkuEvidence, ...]


def _day(raw):
    try:
        d = date.fromisoformat(raw)
        return d if d.isoformat() == raw else None
    except (TypeError, ValueError):
        return None


def _split(c, group):
    s = group.scope
    if ((s.market, s.store, s.period) != (c.market, c.store, f"{c.start}/{c.end}")
            or not group.position_ref.strip() or not group.expected_positions or not _money(group.position_total)):
        return None, "Нужен независимый список выкупов и возвратов конкретной кампании по SKU и периоду."
    positions = {}
    for row in group.positions:
        if (row.scope != s or row.campaign != c.id or row.cutoff != c.cutoff
                or not row.ref.strip() or not _money(row.realized) or type(row.units) is not int
                or not 0 <= row.units <= 1_000_000 or (row.units == 0 and row.realized != Z) or not row.key.strip()):
            return None, "Связь кампании с выкупом или дата учёта возвратов не подтверждены."
        previous = positions.setdefault(row.key, row)
        if (previous.realized, previous.units) != (row.realized, row.units):
            return None, "Позиция выкупа повторилась с другой суммой или количеством."
    units = sum(p.units for p in positions.values())
    if (set(positions) != group.expected_positions or units <= 0
            or sum((p.realized for p in positions.values()), Z) != group.position_total):
        return None, "Список или сумма выкупов после возвратов не сошлись; заказ не заменяет выкуп."
    keys, ads = {}, {}
    for charge in group.charges:
        op = charge.operation
        if (charge.campaign != c.id or op.scope != s or
                (op.article == "ads" and charge.position is not None) or
                (op.article != "ads" and charge.position not in positions)):
            return None, "Расход не связан с кампанией или с её подтверждённым выкупом."
        if keys.setdefault(op.key, charge.position) != charge.position:
            return None, "Одно начисление отнесено к разным выкупам."
        if op.article == "ads":
            ads.setdefault(op.key, op.amount)
    proof = reconcile_expenses(s, group.position_total, group.position_ref,
                               (line.operation for line in group.charges), group.controls)
    if proof["status"] != "verified":
        return None, proof["reason"]
    refs = sorted({group.position_ref, *(p.ref for p in positions.values()),
                   *(r for line in proof["lines"] for r in line["refs"])})
    return ({"sku": s.sku, "retained": units, "afterAds": proof["platformResult"],
             "adSpend": money(sum(ads.values(), Z)), "refs": refs}, sum(ads.values(), Z)), ""


def build_campaign_contribution(campaigns):
    """Only trusted, synthetic fixture adapters call this until native links are certified."""
    campaigns = tuple(campaigns)
    owners = {}
    blocked = set()
    seen = set()
    for c in campaigns:
        key = (c.market, c.store, c.id, c.start, c.end)
        if key in seen:
            blocked.add(key)
        seen.add(key)
        for g in c.evidence:
            claims = [("buyout", p.key) for p in g.positions]
            claims += [("fee", line.operation.key) for line in g.charges]
            for kind, event in claims:
                scope = (c.market, c.store, kind, event)
                owner = (key, g.scope.sku)
                previous = owners.setdefault(scope, owner)
                if previous != owner:
                    blocked.update((key, previous[0]))
    rows = []
    emitted = set()
    for c in campaigns:
        key = (c.market, c.store, c.id, c.start, c.end)
        start, end, cutoff = map(_day, (c.start, c.end, c.cutoff))
        if (key in emitted or c.market not in {"wildberries", "ozon", "yandex"} or not c.store or not c.id
                or not (start and end and start <= end) or not _money(c.spend)
                or c.spend < Z or not c.spend_ref.strip()):
            continue
        emitted.add(key)
        row = {"id": c.id, "period": f"{c.start}/{c.end}", "spend": money(c.spend), "status": "hold",
               "refs": [c.spend_ref], "skus": []}
        rows.append(row)
        if key in blocked:
            row["action"] = "Один выкуп или расход отнесён к нескольким кампаниям или товарам. Уточните связь; окупаемость не считаем."
            continue
        if c.spend == Z:
            row["action"] = "Подтверждён нулевой рекламный расход; окупаемость платного продвижения не оцениваем."
            continue
        if not cutoff or not end <= cutoff < date.today() or not c.expected_skus or len(c.evidence) != len(c.expected_skus) or {g.scope.sku for g in c.evidence} != c.expected_skus:
            row["action"] = "Добавьте связку ID кампании → позиция → выкуп после возвратов и подтверждение даты среза."
            continue
        checks = [_split(c, group) for group in c.evidence]
        gap = next((error for _, error in checks if error), None)
        if gap:
            row["action"] = gap
            continue
        pieces = [value for value, _ in checks]
        if sum((spent for _, spent in pieces), Z) != c.spend:
            row["action"] = "Рекламные начисления по SKU не сошлись с итогом кампании до копейки."
            continue
        row.update(status="verified", cutoff=c.cutoff, skus=[item for item, _ in pieces],
                   action="Уточните себестоимость подтверждённых выкупов. Рекламный расход уже вычтен в R4.")
    return rows

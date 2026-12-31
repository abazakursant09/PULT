"""Strict plan vs fact for one action/SKU. Native adapters must attest links before calling."""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from .financial_rules import Z, money
from .sku_expense_reconciliation import Control, Operation, Scope, _money, reconcile_expenses

FACT_KINDS = ("sale", "return", "commission", "forward", "reverse", "ads", "other")
EXPENSE_KIND = dict(commission="commission", forward="logistics", reverse="logistics", ads="ads", other="other")


@dataclass(frozen=True)
class CampaignScope:
    sku: Scope
    campaign: str
    start: str
    end: str


@dataclass(frozen=True)
class Plan:
    scope: CampaignScope
    sold: int
    unit_price: Decimal
    returns: Decimal
    commission: Decimal
    forward: Decimal
    reverse: Decimal
    ads: Decimal
    other: Decimal  # positive cost or negative credit
    total: Decimal
    ref: str


@dataclass(frozen=True)
class Event:
    scope: CampaignScope
    key: str
    kind: str
    day: str
    position: str
    amount: Decimal
    ref: str
    original: str = ""
    units: int = 0


@dataclass(frozen=True)
class Check:
    scope: CampaignScope
    kind: str
    keys: frozenset[str]
    amount: Decimal
    ref: str


def _day(raw):
    try:
        d = date.fromisoformat(raw)
        return d if d.isoformat() == raw else None
    except (ValueError,TypeError):
        return None


def compare_plan_fact(plan, events, checks, cutoff, control_total, control_ref):
    scope = plan.scope
    out = {"sku": scope.sku.sku, "campaign": scope.campaign, "period": scope.sku.period,
           "status": "hold", "rows": []}

    def hold(reason):
        return {**out, "action": reason}

    start, end, through = map(_day, (scope.start, scope.end, cutoff))
    if (scope.sku.market not in {"wildberries", "ozon", "yandex"} or not scope.sku.store or not scope.sku.sku
            or not scope.campaign.strip() or scope.sku.period != f"{scope.start}/{scope.end}"
            or not all((start,end,through)) or not start <= end <= through < date.today()
            or scope.sku.basis != "gross"):
        return hold("Нужны магазин, SKU, ID акции, закрытый период, срез возвратов и реализация до комиссии.")
    if (type(plan.sold) is not int or plan.sold <= 0 or not plan.ref.strip() or not control_ref.strip()
            or not all(_money(v) for v in (plan.unit_price, plan.returns,plan.commission,plan.forward,plan.reverse,
                                          plan.ads,plan.other,plan.total,control_total))
            or min(plan.unit_price,plan.returns,plan.commission,plan.forward,plan.reverse,plan.ads) < Z):
        return hold("В плане нет подтверждённого количества, цены, статей или контрольной суммы.")
    planned_sales = plan.sold*plan.unit_price
    if (plan.returns > planned_sales or plan.total != planned_sales-plan.returns-plan.commission-plan.forward-
            plan.reverse-plan.ads-plan.other):
        return hold("Статьи плана не сходятся с его итогом до копейки.")
    groups, owners = {}, {}
    for check in checks:
        if (check.scope != scope or check.kind not in FACT_KINDS or check.kind in groups
                or not _money(check.amount) or not check.ref.strip()):
            return hold("Контроль факта относится к другой акции или неоднозначен.")
        for key in check.keys:
            if not key.strip() or key in owners:
                return hold("Один ID операции встречается в нескольких статьях факта.")
            owners[key] = check.kind
        groups[check.kind] = check
    if set(groups) != set(FACT_KINDS):
        return hold("Нужен независимый контроль каждой статьи; неизвестные расходы не равны нулю.")
    indexed, evidence = {}, {}
    for event in events:
        day = _day(event.day)
        if (event.scope != scope or not event.position.strip() or not event.ref.strip() or not day
                or not start <= day <= through or owners.get(event.key) != event.kind or not _money(event.amount)
                or event.kind in {"sale","return"} and (event.amount < Z or type(event.units) is not int or event.units <= 0)
                or event.kind == "sale" and (day > end or event.original)):
            return hold("Операция не связана с этой акцией, SKU и периодом или не прошла контроль.")
        identity = (event.kind,event.amount,event.position,event.day,event.original,event.units)
        if event.key in indexed and indexed[event.key][0] != identity:
            return hold("Повтор ID содержит другую сумму, дату или исходную позицию.")
        indexed.setdefault(event.key,(identity,event))
        evidence.setdefault(event.key,set()).add(event.ref)
    if set(indexed)!=set(owners):
        return hold("Не все операции из контрольного комплекта найдены. Факт не считаем.")
    events = [event for _,event in indexed.values()]
    sales = {event.key:event for event in events if event.kind=="sale"}
    if not sales or len({event.position for event in sales.values()})!=len(sales):
        return hold("Нет подтверждённых продаж по акции или одна позиция продублирована.")
    refunded = {}
    for event in events:
        if event.kind=="sale":
            continue
        origin=sales.get(event.original)
        if not origin or origin.position!=event.position or event.day<origin.day:
            return hold("Нет однозначной связи расхода или возврата с исходной продажей в акции.")
        if event.kind=="return":
            units,amount=refunded.get(origin.key,(0,Z))
            refunded[origin.key]=(units+event.units,amount+event.amount)
    if any(units>sales[k].units or amount>sales[k].amount for k,(units,amount) in refunded.items()):
        return hold("Связанные возвраты превышают исходную продажу.")
    actual = {kind:sum((indexed[key][1].amount for key in groups[kind].keys),Z) for kind in FACT_KINDS}
    if any(actual[kind]!=groups[kind].amount for kind in FACT_KINDS):
        return hold("Одна из статей факта не сошлась с контрольным XLSX до копейки.")
    # Keep one R4 non-overlapping expense reconciliation, including exact logistics IDs.
    ops=[Operation(scope.sku,event.key,EXPENSE_KIND[event.kind],event.amount,event.ref)
         for event in events if event.kind in EXPENSE_KIND]
    controls=[Control(scope.sku,article,frozenset(key for kind in EXPENSE_KIND if EXPENSE_KIND[kind]==article
                         for key in groups[kind].keys),
                      sum((actual[kind] for kind in EXPENSE_KIND if EXPENSE_KIND[kind]==article),Z),
                      " / ".join(groups[kind].ref for kind in EXPENSE_KIND if EXPENSE_KIND[kind]==article))
              for article in ("commission","logistics","ads","other")]
    fact=actual["sale"]-actual["return"]-sum((actual[kind] for kind in EXPENSE_KIND),Z)
    proof=reconcile_expenses(scope.sku,actual["sale"]-actual["return"],groups["sale"].ref,ops,controls)
    if proof["status"]!="verified" or fact!=control_total:
        return hold("Факт не сошёлся с независимым итогом по акции и SKU до копейки.")
    sold=sum(event.units for event in sales.values())
    factors=[
        ("Выкупы до возвратов",plan.unit_price*(sold-plan.sold),("sale",)),
        ("Цена",actual["sale"]-sold*plan.unit_price,("sale",)),
        ("Комиссия",plan.commission-actual["commission"],("commission",)),
        ("Логистика",plan.forward+plan.reverse-actual["forward"]-actual["reverse"],("forward","reverse")),
        ("Возвраты",plan.returns-actual["return"],("return",)),
    ]
    other=plan.ads+plan.other-actual["ads"]-actual["other"]
    if other:
        factors.append(("Прочие расходы и компенсации",other,("ads","other")))
    delta=fact-plan.total
    if sum((amount for _,amount,_ in factors),Z)!=delta:
        return hold("Не удалось разложить разницу до копейки.")
    rows=[{"label":label,"amount":money(amount,True),
           "refs":[plan.ref,*[groups[k].ref for k in kinds],
                   *sorted({ref for k in kinds for key in groups[k].keys for ref in evidence[key]})]}
          for label,amount,kinds in factors]
    first=min(factors,key=lambda f:f[1])
    return {**out,"status":"verified","rows":rows,"plan":money(plan.total),"fact":proof["platformResult"],
            "delta":money(delta,True),"cutoff":cutoff,"soldPlan":plan.sold,"soldFact":sold,
            "returnedFact":sum(units for units,_ in refunded.values()),"refs":[plan.ref,control_ref],
            "action":(f"Сначала сверьте статью «{first[0]}» по строкам плана и факта." if first[1]<Z else
                      "Сверьте подтверждённые операции; причинное влияние акции на спрос не установлено.")}

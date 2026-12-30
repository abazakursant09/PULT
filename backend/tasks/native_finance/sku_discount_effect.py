"""Direct, scope-bound discount bridge. No native export is auto-certified."""
from dataclasses import dataclass
from decimal import Decimal

from .financial_rules import Z, money
from .sku_expense_reconciliation import Control, Operation, Scope, _money, reconcile_expenses

PARTS = {"seller": "Доля продавца", "market": "Денежная доля площадки", "fee": "Плата за участие"}


@dataclass(frozen=True)
class Funding:
    scope: Scope
    key: str
    position: str
    part: str
    amount: Decimal  # unsigned; a linked reversal receives its sign below
    ref: str
    reversal_of: str = ""


@dataclass(frozen=True)
class Check:
    scope: Scope
    part: str
    keys: frozenset[str]
    net: Decimal
    ref: str


@dataclass(frozen=True)
class Basis:
    scope: Scope
    positions: frozenset[str]  # same retained positions used in both bases
    reference: Decimal
    buyer: Decimal
    realization: Decimal
    compensation_at: str  # "realization" or "charges"
    ref: str


def discount_effect(base, funding, checks, expenses, expense_controls):
    s = base.scope
    result = {"sku": s.sku, "period": s.period, "status": "hold", "parts": [], "refs": []}

    def hold(reason):
        return {**result, "action": reason}

    if (s.market not in {"wildberries", "ozon", "yandex"} or not s.sku or not s.store or not s.period
            or not base.positions or not base.ref.strip()):
        return hold("Нужен подтверждённый магазин, период и список позиций SKU.")
    expenses, expense_controls = tuple(expenses), tuple(expense_controls)
    controls, owners = {}, {}
    for check in checks:
        if (check.scope != s or check.part not in PARTS or check.part in controls or not _money(check.net)
                or not check.ref.strip()):
            return hold("Контроль долей неоднозначен или относится к другому магазину, SKU или периоду.")
        for key in check.keys:
            if not key.strip() or key in owners:
                return hold("Один ID указан в нескольких статьях скидки.")
            owners[key] = check.part
        controls[check.part] = check
    entries, refs = {}, {}
    for event in funding:
        if (event.scope != s or event.position not in base.positions or event.part not in PARTS
                or not event.key.strip() or not event.ref.strip() or not _money(event.amount) or event.amount <= Z):
            return hold("Операция скидки не связана с подтверждённой позицией или не является денежной.")
        identity = (event.position, event.part, event.amount, event.reversal_of)
        if event.key in entries and entries[event.key] != identity:
            return hold("Повтор одного ID содержит другую сумму, позицию или плательщика.")
        entries[event.key] = identity
        refs.setdefault(event.key, set()).add(event.ref)
    reversed_amounts = {}
    signed = {}
    for key, (position, part, amount, reversal) in entries.items():
        if reversal:
            old = entries.get(reversal)
            if not old or old[:2] != (position, part) or old[3]:
                return hold("Сторно не связано с исходным начислением того же SKU и плательщика.")
            reversed_amounts[reversal] = reversed_amounts.get(reversal, Z) + amount
            if reversed_amounts[reversal] > old[2]:
                return hold("Сторно превышает сумму исходной операции.")
        signed[key] = -amount if reversal else amount
    net = {}
    for part, label in PARTS.items():
        check = controls.get(part)
        ids = {key for key, value in entries.items() if value[1] == part}
        if check is None or ids != check.keys:
            continue
        charge = sum((signed[key] for key in ids if signed[key] > Z), Z)
        reversal = sum((signed[key] for key in ids if signed[key] < Z), Z)
        if charge + reversal != check.net:
            continue
        net[part] = check.net
        result["parts"].append({"key": part, "label": label, "accrued": money(charge),
                                "reversed": money(reversal, True), "net": money(check.net),
                                "refs": [check.ref, *sorted({ref for k in ids for ref in refs[k]})]})
    if set(net) != set(PARTS):
        missing = ", ".join(label for part, label in PARTS.items() if part not in net)
        return hold(f"Нет полного контроля до копейки: {missing}. Не подставляем ноль, эффект по SKU не считаем.")
    if (not all(_money(x) for x in (base.reference, base.buyer, base.realization))
            or base.compensation_at not in {"realization", "charges"}
            or base.buyer + net["seller"] + net["market"] != base.reference):
        return hold("Не сошлись цена без скидки, платежи покупателя и обе денежные доли на тех же позициях.")
    embedded = base.compensation_at == "realization"
    if base.realization != base.buyer + (net["market"] if embedded else Z):
        return hold("Не доказано, где уже учтена компенсация площадки.")
    # Compare exact economic IDs with R4, never add these lines to the result again.
    indexed = {}
    for op in expenses:
        indexed.setdefault(op.key, set()).add((op.article, op.amount))
    for key,(position,part,_,__) in entries.items():
        required = part == "fee" or (part == "market" and not embedded)
        expected = {("other", signed[key] if part == "fee" else -signed[key])} if required else set()
        if indexed.get(key, set()) != expected:
            return hold("Компенсация, сторно или плата уже учтены в другой строке либо отсутствуют в сверке R4.")
    proof = reconcile_expenses(s, base.realization, base.ref, expenses, expense_controls)
    if proof["status"] != "verified":
        return hold(proof["reason"])
    impact = -(net["seller"] + net["fee"])
    # R4 formatted balance is not used as arithmetic input.
    raw_expenses = sum((check.amount for check in expense_controls
                        if not (check.article == "commission" and s.basis == "net-commission")), Z)
    actual = base.realization - raw_expenses
    return {**result, "status": "verified", "discount": money(net["seller"]+net["market"]),
            "impact": money(impact, True), "before": money(actual-impact), "after": proof["platformResult"],
            "refs": [base.ref, *sorted({ref for part in result["parts"] for ref in part["refs"]})],
            "action": ("Сверьте долю продавца и плату за участие по строкам; компенсация уже в реализации."
                       if embedded else "Сверьте долю продавца и плату за участие; компенсация и сторно уже учтены в начислениях.")}

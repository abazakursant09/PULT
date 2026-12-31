"""Reconcile independently attested SKU expense books; no native form is auto-attested."""
from dataclasses import dataclass
from decimal import Decimal

from .financial_rules import PENNY, Z, money

ARTICLES = {
    "commission": "Комиссия",
    "logistics": "Логистика",
    "ads": "Реклама",
    "other": "Прочие удержания и компенсации",
}


@dataclass(frozen=True)
class Scope:
    market: str
    store: str
    period: str
    sku: str
    basis: str  # gross or already net of commission


@dataclass(frozen=True)
class Operation:
    scope: Scope
    key: str
    article: str
    amount: Decimal  # positive expense, negative related credit
    ref: str


@dataclass(frozen=True)
class Control:
    scope: Scope
    article: str
    keys: frozenset[str]
    amount: Decimal
    ref: str


def _money(x):
    return isinstance(x, Decimal) and x.is_finite() and abs(x) < Decimal("1e13") and x == x.quantize(PENNY)


def reconcile_expenses(scope, realization, realization_ref, operations, controls):
    """A trusted adapter must provide the independently verified operation IDs and totals."""
    def hold(reason):
        return {"status": "hold", "reason": reason, "lines": []}

    if (scope.market not in {"wildberries", "ozon", "yandex"} or not all((scope.store, scope.period, scope.sku))
            or scope.basis not in {"gross", "net-commission"} or not _money(realization) or not realization_ref.strip()):
        return hold("Не подтверждены магазин, SKU, период или база реализации.")
    by_article = {}
    owner = {}
    for control in controls:
        if (control.scope != scope or control.article not in ARTICLES or not control.ref.strip()
                or not _money(control.amount) or control.article in by_article):
            return hold("Контрольные строки расхода не образуют один независимый комплект.")
        for key in control.keys:
            if not key.strip() or key in owner:
                return hold("Один ID начисления повторился в контрольных статьях.")
            owner[key] = control.article
        by_article[control.article] = control
    if set(by_article) != set(ARTICLES):
        return hold("Нет независимого контроля по всем статьям; неизвестная сумма не считается нулём.")
    seen = {}
    for row in operations:
        if (row.scope != scope or not row.ref.strip() or not row.key.strip() or not _money(row.amount)
                or owner.get(row.key) != row.article):
            return hold("Есть несопоставимое или нераспределённое начисление.")
        economic = (row.article, row.amount)
        if row.key in seen and seen[row.key][0] != economic:
            return hold("Повтор начисления содержит другую сумму или статью.")
        seen.setdefault(row.key, (economic, set()))[1].add(row.ref)
    if set(seen) != set(owner):
        return hold("Не все операции из контрольного комплекта найдены в детализации.")
    lines, applied = [], Z
    for article, name in ARTICLES.items():
        control = by_article[article]
        total = sum((seen[key][0][1] for key in control.keys), Z)
        if total != control.amount:
            return hold(f"Статья «{name}» не сходится с контролем до копейки.")
        counted = not (article == "commission" and scope.basis == "net-commission")
        if counted:
            applied += total
        lines.append({"label": name, "amount": money(total), "counted": counted,
                      "refs": [control.ref, *sorted({ref for k in control.keys for ref in seen[k][1]})]})
    return {"status": "verified", "platformResult": money(realization-applied), "lines": lines,
            "refs": [realization_ref]}

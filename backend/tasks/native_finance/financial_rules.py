"""Pure shared v1 rules. Adapters attest scope and source; no names or SKU literals here."""
from dataclasses import dataclass, asdict
from datetime import date, timedelta
from decimal import Decimal as D
from collections import defaultdict

Z = D(0)
PENNY = D(".01")
LABELS = {
    "reconciliation": "Сверка начислений и реализации",
    "expense_growth": "Рост расходов",
    "sku_margin": "Результат по товару",
    "refund": "Возвраты",
}


@dataclass(frozen=True)
class Scope:
    market: str
    store: object  # verified internal grouping identity, never shipped to the browser
    basis: str
    currency: str = "RUB"


@dataclass(frozen=True)
class Fact:
    scope: Scope
    start: date
    end: date
    source: str
    native_id: str
    amount: D | None
    sku: str | None = None
    operation: str | None = None


@dataclass(frozen=True)
class Signal:
    family: str
    status: str
    detail: str
    action: str = ""
    amount: str = ""
    source: str = ""
    sku: str | None = None
    effect: str = ""

    def public(self):
        return {**asdict(self), "label": LABELS[self.family]}


def money(amount: D, signed=False):
    a = amount.quantize(PENNY)
    if not a:
        a = Z
    return format(a, "+,.2f" if signed and a > 0 else ",.2f").replace("-", "−").replace(",", "\u202f").replace(".", ",") + "\u00a0₽"


def missing(family, what):
    return Signal(family, "missing", what)


def same(a: Fact, b: Fact, *, period=True):
    return (a.scope == b.scope and bool(a.scope.store) and bool(a.scope.basis) and a.scope.currency == "RUB"
            and a.start <= a.end and b.start <= b.end
            and (not period or (a.start, a.end) == (b.start, b.end))
            and a.sku == b.sku and a.operation == b.operation
            and bool(a.source) and bool(b.source) and bool(a.native_id) and bool(b.native_id)
            and a.amount is not None and b.amount is not None)


def unique(facts):
    values = {}
    for f in facts:
        key = (f.scope, f.start, f.end, f.source, f.native_id)
        if values.setdefault(key, f) != f:
            return None
    return tuple(values.values())


def reconcile(left, right):
    family = "reconciliation"
    a, b = unique(left), unique(right)
    if a is None or b is None or len(a) != 1 or len(b) != 1:
        return missing(family, "Нужны две независимые версии суммы с однозначным ключом. Повторы с разными значениями не сверяются.")
    a, b = a[0], b[0]
    if a.source == b.source or not a.operation or not same(a, b):
        return missing(family, "Не совпали магазин, период, валюта или операция двух документов.")
    delta = (a.amount - b.amount).quantize(PENNY)
    sources = a.source + " и " + b.source
    if not delta:
        return Signal(family, "clear", f"Суммы двух форм совпали: {money(a.amount)}.", source=sources)
    return Signal(family, "action", f"Первая форма: {money(a.amount)}; вторая: {money(b.amount)}. Это расхождение, не доказанная переплата.",
                  "Сверьте одну и ту же операцию в обеих формах и найдите первичную строку начисления.", money(delta, True),
                  sources, a.sku, "Подтвердите, какая запись верна; не вычитайте разницу из прибыли автоматически.")


def adjacent(a, b):
    if b.start != a.end + timedelta(days=1):
        return False
    if (a.end - a.start).days == (b.end - b.start).days:
        return True
    # Calendar months may have a different number of days.
    return (a.start.day == b.start.day == 1 and (b.end + timedelta(days=1)).day == 1)


def cost_growth(a, b, base_a=None, base_b=None):
    family = "expense_growth"
    if not same(a, b, period=False) or not adjacent(a, b) or min(a.amount, b.amount) < Z:
        return missing(family, "Нужны сопоставимые соседние закрытые периоды одной статьи и одного магазина.")
    delta = (b.amount-a.amount).quantize(PENNY)
    source = f"{b.source}: {a.start:%d.%m.%Y}–{a.end:%d.%m.%Y} → {b.start:%d.%m.%Y}–{b.end:%d.%m.%Y}"
    if delta <= Z:
        return Signal(family, "clear", f"Расход не вырос: {money(a.amount)} → {money(b.amount)}.", source=source)
    detail = f"Расход вырос: {money(a.amount)} → {money(b.amount)}. Это изменение расхода, не переплата."
    if base_a is not None and base_b is not None and min(base_a,base_b) > Z:
        base_effect = (a.amount * (base_b / base_a - 1)).quantize(PENNY)
        load_effect = delta-base_effect
        detail += (f" На 100 ₽ за товар: {money(a.amount/base_a*100)} → {money(b.amount/base_b*100)}. "
                   f"Вклад изменения суммы за товар: {money(base_effect, True)}; вклад нагрузки: {money(load_effect, True)}.")
    else:
        detail += " Причину роста сводка не показывает."
    return Signal(family, "action", detail, "Сверьте строки расхода за обе даты; разделите объём операций и стоимость одной операции.",
                  money(delta, True), source, a.sku, "Сравните расход на единицу в следующем сопоставимом периоде.")


def sku_profit(sale, expenses, cost, required):
    family = "sku_margin"
    if (not sale.scope.store or sale.scope.currency != "RUB" or not sale.sku or sale.amount is None
            or not sale.source or sale.start > sale.end):
        return missing(family,"Нужна выручка по SKU и одному периоду.")
    needed = [name for name in sorted(required) if expenses.get(name) is None]
    if cost is None:
        needed.append("себестоимость")
    if needed:
        return missing(family,"Для результата по SKU нужны: " + ", ".join(needed) + ".")
    if set(expenses) != set(required):
        return missing(family,"Состав расходов неоднозначен: проверьте, какие статьи уже входят в итог.")
    amount = (sale.amount-sum(expenses.values(),Z)-cost).quantize(PENNY)
    if amount >= Z:
        return Signal(family,"clear",f"Результат по этому SKU не отрицательный: {money(amount)}.",source=sale.source,sku=sale.sku)
    ads = expenses.get("продвижение",Z)
    if ads > Z and amount+ads > Z:
        action = f"Сверьте расходы на продвижение по SKU {sale.sku}. Проверьте, останется ли прибыль при меньших расходах."
    else:
        article = max(expenses, key=lambda a:(expenses[a],a)) if expenses else "себестоимость"
        action = f"Проверьте статью «{article}» по SKU {sale.sku}, затем пересчитайте цену покрытия расходов."
    return Signal(family,"action",f"Результат по SKU {sale.sku}: {money(amount)}. Основание: {sale.source}.",
                  action,money(amount),sale.source,sale.sku,"Сравните прибыль и выкупы при том же наборе учтённых расходов.")


def linked_return(sale, reversals, remaining_expense):
    family = "refund"
    rows = unique(reversals)
    if sale is None or not rows or not sale.sku or not sale.operation or sale.amount is None or sale.amount <= Z:
        return missing(family,"Нужны исходная продажа и однозначные строки возвратов без конфликтующих повторов.")
    if any(not same(sale, r, period=False) or r.start < sale.start or r.amount <= Z for r in rows):
        return missing(family,"Возврат и исходная продажа не связаны по магазину, SKU и операции.")
    events = {}
    for r in rows:
        identity = (r.start, r.end, r.amount)
        if events.setdefault(r.native_id, identity) != identity:
            return missing(family,"Один ID возврата имеет разные даты или суммы; нужен исходный документ.")
    total = sum((amount for _, _, amount in events.values()), Z)
    if total > sale.amount:
        return missing(family,"Сумма связанных возвратов больше исходной продажи; проверьте повтор и реквизиты.")
    if remaining_expense is None:
        return Signal(family,"observed",f"Подтверждён возврат {money(total)}. Остаточный расход неизвестен.",
                      source=sale.source,sku=sale.sku)
    if remaining_expense < Z:
        return missing(family,"Отрицательный остаток затрат неоднозначен; нужна детализация сторно.")
    if remaining_expense == Z:
        return Signal(family,"clear",f"Возврат {money(total)}; по проверенным статьям остаточного расхода нет.",
                      source=sale.source,sku=sale.sku)
    return Signal(family,"action",f"Возврат {money(total)}. Подтверждённый неснятый расход {money(remaining_expense)}.",
                  "Сверьте плату и её сторно именно по этой операции.",money(remaining_expense),sale.source,sale.sku,
                  "После сверки посчитайте, какая часть затрат осталась на продавце.")


def coverage(signals):
    grouped = defaultdict(list)
    for s in signals:
        if s not in grouped[s.family]:
            grouped[s.family].append(s)
    return [s.public() for name in LABELS for s in grouped[name]]

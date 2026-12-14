"""Explain changes only on a proven, unchanging monetary basis."""
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from .financial_rules import money


@dataclass(frozen=True)
class Product:
    parts: dict[str, Decimal]   # signed contribution: returns and expenses are negative
    sources: dict[str, str]    # reader-attested locators, not user-provided notes


@dataclass(frozen=True)
class Window:
    scope: tuple[str, str]     # (marketplace, stable shop identifier), never returned
    start: date
    end: date
    basis: str
    products: dict[str, Product]

    @property
    def dates(self):
        return f"{self.start:%d.%m.%Y}–{self.end:%d.%m.%Y}"


def gap(what, basis=""):
    return {"status": "missing", "detail": what, "basis": basis}


def _parts(a, b):
    if not a.parts or a.parts.keys() != b.parts.keys() or a.sources.keys() != a.parts.keys() or b.sources.keys() != b.parts.keys():
        return []
    if any(not x.is_finite() for p in (a, b) for x in p.parts.values()):
        return []
    return [(label, a.parts[label], b.parts[label], b.parts[label]-a.parts[label],
             a.sources[label], b.sources[label]) for label in a.parts]


def _line(parts):
    return [dict(label=k, before=money(a), after=money(b), difference=money(d, True),
                 beforeSource=srca, afterSource=srcb) for k,a,b,d,srca,srcb in parts]


def compare_windows(a, b, coverage_note):
    if (a.scope != b.scope or not all(a.scope) or a.basis != b.basis or not a.basis
            or a.start > a.end or b.start > b.end or a.end + timedelta(days=1) != b.start):
        return gap("Нужны два соседних завершённых периода одного подтверждённого магазина и одинаковый состав сумм.")
    same_length = a.end-a.start == b.end-b.start
    whole_months = a.start.day == b.start.day == (b.end+timedelta(days=1)).day == 1
    if not same_length and not whole_months:
        return gap("Длительности периодов не сопоставимы; неполные периоды не сравниваются.", a.basis)
    pairs = {sku: parts for sku in a.products.keys() & b.products.keys()
             if (parts := _parts(a.products[sku], b.products[sku]))}
    if not pairs:
        return gap("Нет SKU с сопоставимыми подтверждёнными строками в обоих периодах. "
                   "Отсутствующую строку нельзя считать нулём.", a.basis)
    totals = [(sum(p[3] for p in parts), sku, parts) for sku,parts in pairs.items()]
    amount, sku, parts = min(totals, key=lambda x: (x[0], x[1]))
    skipped = len(a.products.keys() | b.products.keys())-len(pairs)
    detail = coverage_note + (f" Не сравнивались SKU без пары или с несопоставимыми строками: {skipped}." if skipped else "")
    if amount >= 0:
        return dict(status="clear", basis=a.basis, beforePeriod=a.dates, afterPeriod=b.dates,
                    detail=f"У {len(pairs)} сопоставленных SKU сумма по этому показателю не снизилась. {detail}")
    driver = min(parts,key=lambda p:(p[3],p[0]))
    return dict(status="action", sku=sku, basis=a.basis, beforePeriod=a.dates, afterPeriod=b.dates,
                before=money(sum(p[1] for p in parts)), after=money(sum(p[2] for p in parts)),
                amount=money(amount, True), driver=driver[0], effect=money(driver[3], True), detail=detail,
                action=f"Начните со статьи «{driver[0]}»: сравните указанные строки этого SKU в обоих периодах. "
                       "Само изменение суммы не доказывает ошибку или изменение тарифа.",
                rows=_line(parts))


def compare_forms(a, b, label_a, label_b):
    """Same period; do not make a time-series finding from two report views."""
    pairs = {sku: parts for sku in a.products.keys() & b.products.keys()
             if (parts := _parts(a.products[sku], b.products[sku])) and any(p[3] for p in parts)}
    if not pairs:
        unpaired = a.products.keys() ^ b.products.keys()
        if not unpaired:
            return None
        sku = min(unpaired)
        present = label_a if sku in a.products else label_b
        absent = label_b if sku in a.products else label_a
        return dict(status="observed", sku=sku, basis=a.basis, beforePeriod=label_a, afterPeriod=label_b,
                    detail=f"SKU есть в форме «{present}», но не найден в форме «{absent}». "
                           "Отсутствие строки не означает нулевую сумму.",
                    action="Откройте обе формы за тот же месяц и отфильтруйте этот SKU.")
    sku, parts = min(pairs.items(), key=lambda item:(-sum(abs(p[3]) for p in item[1]), item[0]))
    driver = min(parts, key=lambda p:(-abs(p[3]),p[0]))
    return dict(status="observed", sku=sku, basis=a.basis, beforePeriod=label_a, afterPeriod=label_b,
                before=money(sum(p[1] for p in parts)), after=money(sum(p[2] for p in parts)),
                amount=money(sum(p[3] for p in parts), True), driver=driver[0], effect=money(driver[3], True),
                detail=f"{a.dates}. Это разница между формами, не падение между периодами и не потеря. "
                       "Продажи и возвраты сверяются отдельно, даже если итог нетто совпал.",
                action=f"Сначала сравните статью «{driver[0]}» в указанных строках двух отчётов.",
                rows=_line(parts))

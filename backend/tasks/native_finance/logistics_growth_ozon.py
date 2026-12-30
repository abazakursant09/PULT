"""Shop-wide Ozon delivery accruals; separate from SKU and partner expenses."""
from calendar import monthrange
from collections import defaultdict
from dataclasses import replace
from datetime import date, timedelta
import re

from .financial_rules import Z, money as rub
from . import explain_ozon as realization, ozon
from .model import money, norm, single_header
from .xlsx import ReportError


_GROUP = "услуги доставки"
_HEADER = (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND)
# Match source labels, not fragments such as "возврат" (which can be goods
# revenue or partner handling). A generic "Доставка" does not prove direction.
_KINDS = {
    "доставка": "Доставка",
    "доставка покупателю": "Доставка покупателю",
    "доставка до покупателя": "Доставка до покупателя",
    "логистика": "Логистика",
    "обратная доставка": "Обратная доставка",
    "обратная логистика": "Обратная логистика",
}
_STORNO = {
    "сторно доставки": "доставка",
    "сторно доставки покупателю": "доставка покупателю",
    "сторно доставки до покупателя": "доставка до покупателя",
    "сторно логистики": "логистика",
    "сторно обратной доставки": "обратная доставка",
    "сторно обратной логистики": "обратная логистика",
}
_NOTE = (
    "База: «Услуги доставки» в XLSX Ozon «По начислениям», по дате начисления, "
    "колонка «Сумма итого» в рублях. Расходы показаны положительными, явное сторно "
    "уменьшает свою статью. Расходы по SKU — часть начислений; свод перевыставленных расходов, "
    "его приложения (в том числе ПВЗ) и товарные возвраты не прибавлены. "
    "Строки начислений не подтверждают количество отправлений или возвратов."
)
_FORMS = "месячный и позаказный отчёты о реализации Ozon"
_DOCUMENT = "исходный XLSX Ozon «По начислениям» того же магазина за полный месяц без фильтров"


def _accrual(sheet, period, store, shop_id):
    """Apply the accrual admission of ozon_sku_charges before any SKU linking."""
    hit = single_header(sheet, _HEADER)
    if not hit or shop_id(sheet) != store:
        return None
    head, cols = hit
    metadata = [
        n for n, row in sheet.rows[:head]
        if re.fullmatch(r"(?:id магазина|идентификатор магазина)(?:\s*[:№]\s*|\s+)" + re.escape(store),
                        " ".join(norm(v) for _, v in sorted(row.items()) if v not in (None, "")))
    ]
    if len(metadata) != 1:
        return None
    preamble = tuple((n, row) for n, row in sheet.rows[:head] if n not in metadata)
    declared, _ = ozon._coverage(preamble, monthly=False)
    if declared != period:
        raise ReportError("Не подтверждён полный месяц без фильтров.")
    native = ozon.reconcile_accruals(replace(
        sheet, rows=tuple((n, row) for n, row in sheet.rows if n not in metadata)))
    if native is None or native.scope != period or native.reported_total != native.total:
        raise ReportError("Не закрыт контрольный итог начислений.")
    final = next(col for col, value in sheet.rows[head][1].items() if norm(value) in ozon._FINAL)
    buckets = defaultdict(lambda: {"charges": Z, "credits": Z, "charge_rows": [], "credit_rows": []})
    seen = set()
    incomplete = False
    control = None
    for line, row in sheet.rows[head + 1:]:
        if any(col != final and norm(v).rstrip(":") in ozon._GRAND_TOTALS for col, v in row.items()) and (
            len([v for v in row.values() if v not in (None, "")]) == 2
        ):
            control = line
        if norm(row.get(cols[ozon._GROUP])) != _GROUP:
            continue
        kind = norm(row.get(cols[ozon._KIND]))
        value = money(row[final])
        target = _STORNO.get(kind, kind)
        label = _KINDS.get(target)
        if label is None:
            # An unidentified credit or storno could reduce any named bucket.
            if value > 0 or kind.startswith("сторно"):
                raise ReportError("Не подтверждена статья корректировки доставки.")
            incomplete |= bool(value)
            continue
        if (target != kind and value <= 0) or (target == kind and value > 0):
            raise ReportError("Знак не соответствует явному типу начисления доставки.")
        fingerprint = tuple(sorted((c, v) for c, v in row.items() if v not in (None, "")))
        if fingerprint in seen:
            raise ReportError("Неразличимые строки доставки в одном отчёте.")
        seen.add(fingerprint)
        amount = buckets[label]
        if target != kind:
            amount["credits"] += value
            amount["credit_rows"].append(line)
        else:
            amount["charges"] -= value
            amount["charge_rows"].append(line)
    if any(_net(bucket) < 0 for bucket in buckets.values()):
        raise ReportError("Сторно превышает расход своей статьи.")
    return buckets, incomplete, control


def _net(bucket):
    return bucket["charges"] - bucket["credits"]


def _unique_accrual(sheets, period, store, shop_id):
    start = date.fromisoformat(period + "-01")
    end = start.replace(day=monthrange(start.year, start.month)[1])
    required = {norm(label) for label in _HEADER}
    versions = {}
    for sheet in sheets:
        if shop_id(sheet) != store:
            continue
        head = next((i for i, (_, row) in enumerate(sheet.rows[:40])
                     if required <= {norm(v) for v in row.values()}), None)
        if head is None:
            continue
        # Route each explicit interval before validating the complete preamble.
        if not any(bounds and bounds[0] <= end and start <= bounds[1]
                   for entry in sheet.rows[:head]
                   for _, bounds in (ozon._coverage((entry,), monthly=False),)):
            continue
        fingerprint = (sheet.date_epoch, tuple(
            (line, tuple(sorted(row.items()))) for line, row in sheet.rows))
        versions.setdefault(fingerprint, sheet)
    if len(versions) != 1:
        return None
    return _accrual(next(iter(versions.values())), period, store, shop_id)


def ozon_logistics_growth(groups, sheets, shop_id, *, period: str | None = None, blocked=(), as_of=None) -> dict:
    """Project two adjacent realization closures and their matching accrual sheets.

    groups and blocked are from compute_cabinet._ozon_groups; sheets and shop_id
    are the same inputs as ozon_charges. period pins the later YYYY-MM month;
    by default use the latest realization month, including disputed months.
    """
    blocked = frozenset(blocked)
    available = groups.keys() | blocked
    active = period if period is not None else max(available, default=None)
    result = dict(period=None, note=_NOTE, rows=[],
                  emptyAction=f"Добавьте {_FORMS} за два соседних закрытых месяца одного магазина.")
    if not isinstance(active, str) or not re.fullmatch(r"[0-9]{4}-(0[1-9]|1[0-2])", active):
        return result
    if active <= "0001-01":
        return result
    prior = (date.fromisoformat(active + "-01") - timedelta(days=1)).isoformat()[:7]
    months = (prior, active)
    result["period"] = f"{prior} → {active}"
    if active >= (as_of or date.today()).isoformat()[:7]:
        result["emptyAction"] = f"Месяц {active} ещё не закрыт. Выберите два предыдущих закрытых месяца."
        return result
    stores = []
    missing = []
    for month in months:
        forms = groups.get(month, {})
        needed = {realization._MONTHLY, realization._ORDER}
        if month in blocked:
            missing.append(f"За {month} оставьте по одной версии: {_FORMS} одного документа и магазина.")
        elif forms.keys() != needed:
            form = ("позаказный отчёт о реализации Ozon" if realization._MONTHLY in forms else
                    "месячный отчёт о реализации Ozon" if realization._ORDER in forms else _FORMS)
            missing.append(f"За {month} добавьте {form} того же магазина.")
        else:
            monthly, store, _ = forms[realization._MONTHLY]
            order, order_store, _ = forms[realization._ORDER]
            if (not store or store != order_store or not monthly.document or monthly.document != order.document
                    or monthly.period != month or order.period != month):
                missing.append(f"За {month} подтвердите один ID магазина и документ в обеих формах реализации Ozon.")
            elif not monthly.items or monthly.items != order.items:
                missing.append(f"За {month} сверьте все SKU в двух формах реализации Ozon: продажи и возвраты отдельно.")
                if conflict := realization._projection_conflict(month, forms):
                    result["conflict"] = conflict
            else:
                stores.append(store)
    if missing:
        result["emptyAction"] = " ".join(missing)
        return result
    if stores[0] != stores[1]:
        result["emptyAction"] = f"Добавьте {_FORMS} за {prior} и {active} с одним подтверждённым ID магазина."
        return result

    sheets = tuple(sheets)
    checked = []
    for month in months:
        try:
            ledger = _unique_accrual(sheets, month, stores[0], shop_id)
        except ReportError:
            ledger = None
        if ledger is None:
            missing.append(f"За {month} оставьте один {_DOCUMENT}, с совпавшим контрольным итогом "
                           "и однозначными строками доставки и сторно.")
        else:
            checked.append(ledger)
    if missing:
        result["emptyAction"] = " ".join(missing)
        return result

    (before, before_partial, before_control), (after, after_partial, after_control) = checked
    gaps = [
        f"За {month} добавьте {_DOCUMENT} с явной статьёй «{label}»."
        for month, found, other in ((prior, before, after), (active, after, before))
        for label in sorted(other.keys() - found.keys())
    ]
    for month, partial in zip(months, (before_partial, after_partial), strict=True):
        if partial:
            gaps.append(f"За {month} проверьте {_DOCUMENT}: есть нераспознанный тип услуги доставки.")
    def line(label, left, right, refs):
        return dict(label=label, before=rub(left), after=rub(right), refs=refs,
                    action=f"Сверьте «{label}» и явное сторно в «По начислениям» за {prior} и {active}.")

    def ref(month, rows):
        return f"Ozon «По начислениям», {month}, строки " + ", ".join(map(str, rows[:4])) + (
            f" и ещё {len(rows)-4}" if len(rows) > 4 else "")

    for label in sorted(before.keys() & after.keys()):
        a, b = before[label], after[label]
        evidence = [ref(month, sorted(bucket["charge_rows"] + bucket["credit_rows"]))
                    for month, bucket in ((prior, a), (active, b))]
        row = line(label, _net(a), _net(b), evidence)
        charges_delta, credits_delta = b["charges"] - a["charges"], a["credits"] - b["credits"]
        row["note"] = (f"Начислено: {rub(a['charges'])} → {rub(b['charges'])}; "
                       f"сторно уменьшило начисления на {rub(a['credits'])} → {rub(b['credits'])}. "
                       "Это составляющие суммы нетто, не отдельные расходы. Количество операций и тариф не подтверждены.")
        if _net(b) > _net(a):
            focus = "credit_rows" if credits_delta > charges_delta else "charge_rows"
            kind = "сторно (сумма, уменьшающая расход, стала меньше)" if focus == "credit_rows" else "начисления"
            source = "; ".join(ref(month, bucket[focus]) if bucket[focus] else
                               f"{month}: в сверенном отчёте таких строк нет"
                               for month, bucket in ((prior, a), (active, b)))
            row["action"] = f"Сначала сверьте {kind} по статье «{label}»: {source}."
        result["rows"].append(row)
    if gaps:
        result["note"] += " " + " ".join(gaps)
        result["emptyAction"] = " ".join(gaps)
    else:
        result["emptyAction"] = f"Проверьте «Услуги доставки» в «По начислениям» за {prior} и {active}."
    # Do not publish a total for a missing/unknown section, or sum anything
    # outside the delivery group. Each included source row has one bucket.
    if result["rows"] and not gaps and before_control is not None and after_control is not None:
        result["total"] = line("Услуги доставки — нетто",
                               sum(map(_net, before.values())), sum(map(_net, after.values())),
                               [f"Ozon «По начислениям», {month}, группа «Услуги доставки»; "
                                f"контроль всего отчёта — строка {control}"
                                for month, control in zip(months, (before_control, after_control), strict=True)])
    return result

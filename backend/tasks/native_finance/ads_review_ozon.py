"""Seller-facing spend proven by Ozon's native accrual ledger."""
from calendar import monthrange
from collections import defaultdict
from dataclasses import replace
from datetime import date, timedelta
import re

from .financial_rules import money as rub
from . import explain_ozon as realization, ozon
from .model import identifier, money, norm, single_header
from .xlsx import ReportError


_GROUP = "продвижение и реклама"
_HEADER = (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND)
_SHOP = re.compile(r"(?:id магазина|идентификатор магазина)(?:\s*[:№]\s*|\s+)(.+)")
_MONTH = re.compile(r"[0-9]{4}-(?:0[1-9]|1[0-2])")
_DOCUMENT = "XLSX Ozon «По начислениям» того же магазина за полный месяц без фильтров"
_NOTE = (
    "Расход нетто по группе «Продвижение и реклама» в Ozon «По начислениям»: "
    "списания показаны как расход, относимые сторно его уменьшают. "
    "Отчёты о реализации не подтверждают связь выкупов и возвратов с рекламой."
)


def _column(header, *names):
    found = [col for col, value in header.items() if norm(value) in names]
    if len(found) > 1:
        raise ReportError("Неоднозначная колонка начислений.")
    return found[0] if found else None


def _optional_id(value):
    if value in (None, ""):
        return ""
    value = identifier(value)
    if not re.fullmatch(r"[0-9]{1,32}", value):
        raise ReportError("Неоднозначный идентификатор в начислениях.")
    return value


def _read(sheet, preamble, month, store):
    hit = single_header(sheet, _HEADER)
    if hit is None:
        raise ReportError("Не подтверждён заголовок начислений.")
    head, cols = hit
    shop_lines = [
        (line, match[1]) for line, row in preamble
        if (match := _SHOP.fullmatch(" ".join(
            norm(v) for _, v in sorted(row.items()) if v not in (None, ""))))
    ]
    if len(shop_lines) != 1 or shop_lines[0][1] != str(store):
        raise ReportError("Не подтверждён магазин в самом отчёте.")
    shop_line = shop_lines[0][0]
    native = ozon.reconcile_accruals(replace(
        sheet, rows=tuple(entry for entry in sheet.rows if entry[0] != shop_line)))
    if (native is None or native.scope != month or native.reported_total is None
            or native.total != native.reported_total):
        raise ReportError("Не подтверждены полный месяц и контрольный итог.")
    header = sheet.rows[head][1]
    final = next(col for col, value in header.items() if norm(value) in ozon._FINAL)
    campaign_col = _column(header, "id кампании", "идентификатор кампании")
    sku_col = _column(header, "sku", "sku ozon")
    entries = defaultdict(list)
    seen = set()
    control = None
    for line, row in sheet.rows[head + 1:]:
        if not any(v not in (None, "") for v in row.values()):
            continue
        control = line  # The native parser requires its only control at the end.
        if norm(row.get(cols[ozon._GROUP])) != _GROUP:
            continue
        kind = norm(row.get(cols[ozon._KIND]))
        storno = kind.startswith("сторно ")
        article = kind.removeprefix("сторно ") if storno else kind
        # Do not publish arbitrary row text or treat a freestanding correction as an article.
        if (not re.fullmatch(r"[а-яa-z][а-яa-z \-«»()/.,]{0,119}", article)
                or article.startswith(("сторно", "корректировка"))):
            raise ReportError("Не подтверждена статья продвижения.")
        campaign = _optional_id(row.get(campaign_col))
        sku = _optional_id(row.get(sku_col))
        booking = row.get(cols[ozon._ID])
        booking = identifier(booking) if booking not in (None, "") else ""
        if str(store) in (campaign, sku):
            raise ReportError("Неоднозначная область статьи продвижения.")
        value = money(row[final])
        if storno and value <= 0:
            raise ReportError("Знак не соответствует сторно.")
        booked = row[cols[ozon._BOOKED]]
        if not isinstance(booked, str):
            booked = sheet.source_date(booked)
        day = ozon._booking_day(booked)
        # The native ID may be shared across services or days. An indistinguishable
        # booking slot within this article is not sufficient proof of two charges.
        slot = (article, campaign, sku, day, booking, kind, value > 0)
        if not booking:
            slot += (value,)
        if slot in seen:
            raise ReportError("Повтор или конфликт строки рекламных начислений.")
        seen.add(slot)
        entries[article, campaign].append((sku, booking, value, storno, line))

    campaigns = defaultdict(set)
    for article, campaign in entries:
        campaigns[article].add(campaign)
    if (_GROUP in campaigns and len(campaigns) > 1) or any(
        "" in ids and len(ids) > 1 for ids in campaigns.values()
    ):
        raise ReportError("Итоговая статья может пересекаться с её детализацией.")

    buckets = {}
    for key, lines in entries.items():
        skus = {sku for sku, *_ in lines}
        if "" in skus and len(skus) > 1:
            raise ReportError("Начисления без SKU могут пересекаться с детализацией.")
        debits = {(sku, booking) for sku, booking, value, _, _ in lines if value < 0}
        debit_skus = {sku for sku, _ in debits}
        if any(value > 0 and not (
            sku in debit_skus if storno else booking and (sku, booking) in debits
        ) for sku, booking, value, storno, _ in lines):
            raise ReportError("Не подтверждена связь корректировки со списанием.")
        buckets[key] = (sum((-value for _, _, value, _, _ in lines), 0),
                        frozenset(skus), tuple(line for *_, line in lines))
    return buckets, control


def _ledger(sheets, shop_id, month, start, end, store):
    versions = {}
    required = {norm(label) for label in _HEADER}
    for sheet in sheets:
        if shop_id(sheet) != store:
            continue
        head = next((i for i, (_, row) in enumerate(sheet.rows[:40])
                     if required <= {norm(v) for v in row.values()}), None)
        if head is None:
            continue
        preamble = sheet.rows[:head]
        # Route using labelled bounds before validating any rows. Even contradictory
        # declarations can only make the months they touch ambiguous.
        if not any(bounds and bounds[0] <= end and start <= bounds[1]
                   for entry in preamble
                   for _, bounds in (ozon._coverage((entry,), monthly=False),)):
            continue
        fingerprint = (sheet.date_epoch, tuple(cells for _, row in sheet.rows
                       if (cells := tuple(sorted((c, v) for c, v in row.items()
                                                 if v not in (None, ""))))))
        versions.setdefault(fingerprint, (sheet, preamble))
    if len(versions) != 1:
        raise ReportError("Нужна одна версия начислений этого месяца.")
    sheet, preamble = next(iter(versions.values()))
    return _read(sheet, preamble, month, store)


def _bounds(month):
    if not isinstance(month, str) or not _MONTH.fullmatch(month):
        return None
    try:
        start = date.fromisoformat(month + "-01")
    except ValueError:
        return None
    return start, start.replace(day=monthrange(start.year, start.month)[1])


def _realization_scope(groups, month, blocked):
    forms = groups.get(month, {})
    if month in blocked or forms.keys() != {realization._MONTHLY, realization._ORDER}:
        return None
    monthly, store, _ = forms[realization._MONTHLY]
    order, order_store, _ = forms[realization._ORDER]
    if (not store or store != order_store or not monthly.document or monthly.document != order.document
            or monthly.period != month or order.period != month or not monthly.items or not order.items):
        return None
    return store, monthly.items, order.items


def ozon_ads_review(groups, sheets, shop_id, *, period: str | None = None, blocked=(), as_of=None) -> dict:
    """Review the pinned/latest closed candidate month and its calendar predecessor.

    Pass native parsed groups/blocked from _ozon_groups and native Sheet objects
    with the candidate's shop_id callback. Periods are inclusive accrual dates.
    """
    result = dict(period=None, note=_NOTE, rows=[],
                  emptyAction=f"Добавьте {_DOCUMENT} и обе формы реализации Ozon.")
    blocked = frozenset(blocked)
    active = period if period is not None else max(groups.keys() | blocked, default=None)
    bounds = _bounds(active)
    if not bounds:
        return result
    result["period"] = active
    today = as_of if as_of is not None else date.today()
    if bounds[1] >= today:
        result["emptyAction"] = f"Выберите закрытый месяц перед {active}."
        return result
    if not (current := _realization_scope(groups, active, blocked)):
        result["emptyAction"] = f"За {active} сверьте обе формы реализации одного магазина."
        return result
    store, items, order_items = current
    if items != order_items:
        result["emptyAction"] = f"За {active} сверьте обе формы реализации одного магазина."
        if conflict := realization._projection_conflict(active, groups[active]):
            result["conflict"] = conflict
            result["emptyAction"] = conflict["action"]
        return result
    sheets = tuple(sheets)
    try:
        after, after_control = _ledger(sheets, shop_id, active, *bounds, store)
    except ReportError:
        result["emptyAction"] = f"За {active} оставьте один {_DOCUMENT} со сверенным итогом."
        return result

    before = {}
    prior = None
    if bounds[0] > date.min:
        prior = (bounds[0] - timedelta(days=1)).isoformat()[:7]
        earlier = _realization_scope(groups, prior, blocked)
        if earlier and earlier[0] == store and earlier[1] == earlier[2]:
            try:
                before, before_control = _ledger(sheets, shop_id, prior, *_bounds(prior), store)
            except ReportError:
                pass
        if not before:
            result["note"] += f" За {prior} нет сопоставимой подтверждённой базы."

    def reference(month, lines, control):
        excerpt = ", ".join(map(str, lines[:8])) + (f" и ещё {len(lines)-8}" if len(lines)>8 else "")
        return (f"Ozon «По начислениям», {month}, строки {excerpt}; "
                f"контроль отчёта — строка {control}.")

    for (article, campaign), (amount, skus, lines) in sorted(after.items()):
        label = article[0].upper() + article[1:]
        if campaign:
            label += f" · кампания {campaign}"
        row = dict(label=label, spent=rub(amount), refs=[reference(active, lines, after_control)],
                   action="Сверьте эту статью и её сторно в «По начислениям».")
        known_skus = skus != {""} and skus <= items.keys()
        if campaign and known_skus and len(skus) == 1:
            row["sku"] = next(iter(skus))
        previous = before.get((article, campaign))
        if (previous and previous[1] == skus
                and (skus == {""} or (known_skus and skus <= earlier[1].keys()))):
            row["previous"] = rub(previous[0])
            row["refs"].append(reference(prior, previous[2], before_control))
        result["rows"].append(row)
    result["emptyAction"] = (
        f"Проверьте группу «Продвижение и реклама» в «По начислениям» за {active}; "
        "отсутствие строк не означает нулевой расход.")
    return result

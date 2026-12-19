"""Local YM ad spend from controlled, explicitly named service detail only."""

import re
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from .ym_evidence import _CATEGORY, _cents
from .ym_evidence import _checked, _controlled, _month, _reconciled, _rubles
from . import yandex as ym
from .model import identifier, money, norm, single_header
from .xlsx import ReportError


_ARTICLES = {norm(label): label for label in ("Буст продаж", "Буст показов")
             if _CATEGORY.get(norm(label)) == "ym_service_promotion"}
_RUB = {"rub", "643", "₽", "руб", "руб.", "российский рубль"}
_NOTE = ("Расход по статьям продвижения одного магазина, не по кампании или SKU. "
         "Платежи покупателей не входят в расход. Связанные выкупы после возвратов не подтверждены.")
_EMPTY = ("Загрузите один полный отчёт «По стоимости услуг» за закрытый месяц одного "
          "магазина с контрольным итогом и детализацией продвижения.")


def _snapshot(entries, period, store_id):
    selected = _controlled(entries, "ym_services", period, store_id)
    if len(selected) != 1:
        return None
    report, sheets = selected[0]
    if not _reconciled(report) or not _checked(report, sheets):
        return None

    coverage = ym._Coverage()
    articles, incomplete = {}, set()
    try:
        for i, sheet in enumerate(sheets, 1):
            part = ym._service_part(sheet, coverage)
            if part is None:
                if ym._service_control(sheet, coverage) is None and ym._metadata_sheet(sheet):
                    coverage.sections.append([ym._metadata_line(row) for _, row in sheet.rows])
                continue  # Controls are evidence, not charges.
            _, count, _, labels, _ = part
            corrections = {label for label in labels if any(word in label for word in
                           ("сторно", "корректиров", "перерасч"))}
            for label in corrections:
                targets = {name for name in _ARTICLES if name in label}
                other = re.sub(r"^(?:сторно|корректировка|перерасчет)\s+", "", label)
                if not targets and other not in _CATEGORY.keys() - _ARTICLES.keys():
                    targets = _ARTICLES.keys()  # An unassigned adjustment might affect either article.
                incomplete.update(targets)
            if not labels.intersection(_ARTICLES):
                continue

            start, _ = single_header(sheet, (ym._STORE, ym._ACT))
            lower, upper = sheet.rows[start][1], ym._upper(sheet, start)
            header = {**{c: v for c, v in upper.items() if norm(v) == norm(ym._COST)
                         and lower.get(c) in ym._BLANK},
                      **{c: v for c, v in lower.items() if v not in ym._BLANK}}
            name_col = ym._column(header, ym._SERVICE, "Название услуги")
            cost = ym._column(header, ym._COST)
            currency = ym._column(header, "Валюта", "Код валюты", "Валюта услуги", "Валюта стоимости услуги")
            detail_cols = [ym._column(header, key) for key in (ym._ORDER, ym._SKU)]
            found = defaultdict(list)
            seen = set()
            rows = ((n, row) for n, row in sheet.rows[start + 1:]
                    if any(value not in ym._BLANK for value in row.values()))
            for _, (n, row) in zip(range(count), rows):
                name = norm(identifier(row.get(name_col)))
                if name not in _ARTICLES:
                    continue
                raw = row.get(cost)
                # The native final-cost field is in rubles. An explicit
                # currency declaration may not contradict or leave it unknown.
                if raw in ym._BLANK or currency is not None and norm(row.get(currency)) not in _RUB:
                    incomplete.add(name)
                    continue
                value = money(raw)
                _cents(value)  # Reject fractions of a kopeck; never round the evidence.
                key = (name, value, tuple(sorted((c, norm(v)) for c, v in row.items()
                                                 if c not in (name_col, cost) and v not in ym._BLANK)))
                if key in seen:
                    incomplete.add(name)
                seen.add(key)
                detail = any(row.get(c) not in ym._BLANK for c in detail_cols)
                found[name].append((n, value, detail))

            for name, lines in found.items():
                # Without operation IDs, overlapping sheets or unpartitioned
                # shop aggregates mixed with item detail cannot prove a net.
                if name in articles or len({detail for _, _, detail in lines}) != 1:
                    incomplete.add(name)
                    continue
                signed = [n for n, value, _ in lines if value < 0]
                charges = [n for n, value, _ in lines if value >= 0]
                refs = [f"{period} · «По стоимости услуг», лист {i}, {kind}: {', '.join(map(str, numbers))}"
                        for kind, numbers in (("строки начислений", charges), ("строки со знаком минус", signed))
                        if numbers]
                articles[name] = sum((value for _, value, _ in lines), Decimal(0)), refs, bool(signed)
    except (ReportError, ValueError):
        return None

    bases = {basis for section in coverage.sections for line in section
             for basis in ym._BASES["ym_services"] if basis in line}
    if len(bases) != 1 or coverage.scope("ym_services") != period:
        return None
    return bases.pop(), {name: data for name, data in articles.items() if name not in incomplete}, incomplete


def ym_ads_review(services, *, period: str, store_id: str, as_of: date | None = None) -> dict:
    """Project native `(report, sheets)` pairs for one closed calendar month.

    Only the immediately preceding closed month can supply `previous`.
    Neither YM marketing sales nor these service reports prove attribution.
    """
    result = dict(period=None, note=_NOTE, emptyAction=_EMPTY, rows=[])
    if not _month(period) or date.fromisoformat(period + "-01") >= (as_of or date.today()).replace(day=1):
        return result
    result["period"] = period
    if not isinstance(store_id, str) or not re.fullmatch(r"[1-9][0-9]{0,14}", store_id):
        return result

    entries = tuple(services)
    current = _snapshot(entries, period, store_id)
    if current is None:
        return result
    basis, articles, incomplete = current
    if incomplete:
        result["note"] += " Статьи с неразнесённым сторно, пропусками или пересечением строк не показаны."

    first = date.fromisoformat(period + "-01")
    before = _snapshot(entries, (first - timedelta(days=1)).isoformat()[:7], store_id) if first > date.min else None
    comparable = before[1] if before and before[0] == basis else {}
    for name, label in _ARTICLES.items():
        if name not in articles:
            continue
        amount, refs, signed = articles[name]
        row = dict(label=label, spent=_rubles(amount), refs=refs,
                   action=f"Сверьте начисления и сторно по статье «{label}» в детализации услуг.")
        if signed:
            row["note"] = "В нетто включены отрицательные строки с тем же названием услуги."
        if name in comparable:
            old_amount, old_refs, _ = comparable[name]
            row.update(previous=_rubles(old_amount), refs=[*old_refs, *refs])
        result["rows"].append(row)
    return result

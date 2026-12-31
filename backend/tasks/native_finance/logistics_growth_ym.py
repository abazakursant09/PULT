"""Compare exact native YM logistics articles, not order or payout measures."""

import re
from datetime import date, timedelta

from .ym_evidence import _CATEGORY
from .ym_evidence import _checked, _controlled, _month, _reconciled, _rubles
from . import yandex as ym
from .model import norm
from .xlsx import ReportError


_ARTICLES = {
    name: label
    for label in ("Доставка", "Доставка покупателю", "Обратная логистика")
    if _CATEGORY.get(name := norm(label)) == "ym_service_logistics"
}
_NOTE = (
    "Только конечная стоимость строк с точным названием услуги, с учётом знака. "
    "Это не итог всех услуг и не стоимость по заказам. Количество услуг не подтверждено."
)
_EMPTY = (
    "Загрузите по одному полному отчёту «По стоимости услуг» за каждый из двух "
    "соседних закрытых месяцев одного магазина, с одинаковой базой дат и контрольными итогами."
)


def _snapshot(entries, period, store_id):
    selected = _controlled(entries, "ym_services", period, store_id)
    if len(selected) != 1:
        return None
    report, sheets = selected[0]
    if not _reconciled(report) or not _checked(report, sheets):
        return None

    coverage = ym._Coverage()
    amounts, refs, components = {}, {}, {}
    excluded = False
    try:
        for i, sheet in enumerate(sheets, 1):
            names = {}
            signed = {}
            part = ym._service_part(sheet, coverage, amounts=names, signed_lines=signed)
            if part is None:
                # The native workbook parser already validated any control/cover.
                # Its declarations must not contradict the detail's date basis.
                if ym._service_control(sheet, coverage) is None and ym._metadata_sheet(sheet):
                    coverage.sections.append([ym._metadata_line(row) for _, row in sheet.rows])
                continue
            excluded |= bool(names.keys() - _ARTICLES.keys())
            articles = names.keys() & _ARTICLES.keys()
            if not articles:
                continue
            for name in articles:
                entries = signed[name]
                numbers = [n for n, _ in entries]
                # The native article has no stable operation ID at this layer.
                # Repeated labels across sheets may overlap; never pick a last value.
                if not numbers or name in amounts:
                    return None
                amounts[name] = names[name]
                refs[name] = _ref(period, i, numbers)
                components[name] = (i, [(n, v) for n, v in entries if v > 0],
                                       [(n, v) for n, v in entries if v < 0])
    except ReportError:
        return None

    bases = {basis for section in coverage.sections for line in section
             for basis in ym._BASES["ym_services"] if basis in line}
    if len(bases) != 1:
        return None
    return bases.pop(), amounts, refs, excluded, components


def _ref(period, sheet, numbers):
    indices = ", ".join(map(str, numbers[:5]))
    more = f" (ещё {len(numbers) - 5})" if len(numbers) > 5 else ""
    return f"{period} · «По стоимости услуг», лист {sheet}, строки {indices}{more}"


def ym_logistics_growth(services, *, period: str, store_id: str,
                        as_of: date | None = None) -> dict:
    """Compare the selected closed calendar month with its immediate predecessor.

    `services` is an iterable of native `(report, sheets)` pairs, as in
    `ym_return_cost`. No order or payment report is a service denominator.
    """
    result = dict(period=None, note=_NOTE, emptyAction=_EMPTY, rows=[])
    if not _month(period) or not isinstance(store_id, str) or not re.fullmatch(r"[1-9][0-9]{0,14}", store_id):
        return result
    current = date.fromisoformat(period + "-01")
    if current <= date.min or current >= (as_of or date.today()).replace(day=1):
        return result
    previous = (current - timedelta(days=1)).isoformat()[:7]
    result["period"] = f"{previous} → {period}"
    result["emptyAction"] = f"Сверьте исходные XLSX Яндекс Маркета «По стоимости услуг» за {previous} и {period} по одному магазину."

    entries = tuple(services)
    before = _snapshot(entries, previous, store_id)
    after = _snapshot(entries, period, store_id)
    if before is None or after is None:
        unresolved = [month for month, snapshot in ((previous, before), (period, after)) if snapshot is None]
        result["emptyAction"] = ("Добавьте или замените XLSX Яндекс Маркета «По стоимости услуг» за "
                                 + " и ".join(unresolved)
                                 + ": полный месяц, один магазин и сходящийся контрольный итог.")
        return result
    if before[0] != after[0]:
        result["note"] += " Базы дат в отчётах различаются; сравнение недоступно."
        result["emptyAction"] = f"Добавьте XLSX «По стоимости услуг» за {previous} и {period} с одной базой дат."
        return result
    result["comparisonBasis"] = after[0]
    result["note"] += f" База: {after[0]}."
    old, new = before[1], after[1]
    if before[3] or after[3]:
        result["note"] += " Другие названия услуг и отдельно названные корректировки не включены."
    if old.keys() != new.keys() or not (old.keys() & new.keys()):
        result["note"] += " Отсутствие одноимённой строки не считается нулём."
    for name in _ARTICLES.keys() & old.keys() & new.keys():
        label = _ARTICLES[name]
        row = dict(
            label=label, before=_rubles(old[name]), after=_rubles(new[name]),
            refs=[before[2][name], after[2][name]],
            action=f"Сверьте конечную стоимость и корректировки по статье «{label}» за оба месяца.",
        )
        a, b = before[4][name], after[4][name]
        charge_a, charge_b = (sum(v for _, v in entry[1]) for entry in (a, b))
        adjustment_a, adjustment_b = (sum(v for _, v in entry[2]) for entry in (a, b))
        row["note"] = (f"Положительные строки: {_rubles(charge_a)} → {_rubles(charge_b)}; "
                       f"отрицательные строки той же статьи: {_rubles(adjustment_a)} → {_rubles(adjustment_b)}. "
                       "Обе части уже учтены в конечной сумме; количество услуг и тариф не подтверждены.")
        if new[name] > old[name]:
            focus = 2 if adjustment_b - adjustment_a > charge_b - charge_a else 1
            kind = "отрицательные строки стоимости (они стали меньше по модулю)" if focus == 2 else "положительные строки стоимости"
            source = "; ".join(_ref(month, entry[0], [n for n, _ in entry[focus]]) if entry[focus] else
                               f"{month}: в сверенном отчёте таких строк нет"
                               for month, entry in ((previous, a), (period, b)))
            row["action"] = f"Сначала сверьте {kind} по статье «{label}»: {source}."
        result["rows"].append(row)
    result["rows"].sort(key=lambda row: row["label"])
    return result

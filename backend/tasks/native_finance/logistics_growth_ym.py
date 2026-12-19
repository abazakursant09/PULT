"""Compare exact native YM logistics articles, not order or payout measures."""

import re
from datetime import date, timedelta

from .ym_evidence import _CATEGORY
from .ym_evidence import _checked, _controlled, _month, _reconciled, _rubles
from . import yandex as ym
from .model import identifier, norm, single_header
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
    amounts, refs = {}, {}
    excluded = False
    try:
        for i, sheet in enumerate(sheets, 1):
            names = {}
            part = ym._service_part(sheet, coverage, amounts=names)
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
            start, _ = single_header(sheet, (ym._STORE, ym._ACT))
            name_col = ym._column(sheet.rows[start][1], ym._SERVICE, "Название услуги")
            locations = {name: [] for name in articles}
            rows = ((n, row) for n, row in sheet.rows[start + 1:]
                    if any(value not in ym._BLANK for value in row.values()))
            # As in driver_ym, the native part count excludes the trailing subtotal.
            for _, (n, row) in zip(range(part[1]), rows):
                name = norm(identifier(row.get(name_col)))
                if name in locations:
                    locations[name].append(n)
            for name, numbers in locations.items():
                # The native article has no stable operation ID at this layer.
                # Repeated labels across sheets may overlap; never pick a last value.
                if not numbers or name in amounts:
                    return None
                amounts[name] = names[name]
                indices = ", ".join(map(str, numbers[:5]))
                more = f" (ещё {len(numbers) - 5})" if len(numbers) > 5 else ""
                refs[name] = f"{period} · «По стоимости услуг», лист {i}, строки {indices}{more}"
    except ReportError:
        return None

    bases = {basis for section in coverage.sections for line in section
             for basis in ym._BASES["ym_services"] if basis in line}
    if len(bases) != 1:
        return None
    return bases.pop(), amounts, refs, excluded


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
        return result
    if before[0] != after[0]:
        result["note"] += " Базы дат в отчётах различаются; сравнение недоступно."
        return result
    result["note"] += f" База: {after[0]}."
    old, new = before[1], after[1]
    if before[3] or after[3]:
        result["note"] += " Другие названия услуг и отдельно названные корректировки не включены."
    if old.keys() != new.keys() or not (old.keys() & new.keys()):
        result["note"] += " Отсутствие одноимённой строки не считается нулём."
    for name in _ARTICLES.keys() & old.keys() & new.keys():
        label = _ARTICLES[name]
        result["rows"].append(dict(
            label=label, before=_rubles(old[name]), after=_rubles(new[name]),
            refs=[before[2][name], after[2][name]],
            action=f"Сверьте конечную стоимость и корректировки по статье «{label}» за оба месяца.",
        ))
    result["rows"].sort(key=lambda row: row["label"])
    return result

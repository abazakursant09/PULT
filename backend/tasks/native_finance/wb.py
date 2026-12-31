"""WB weekly goods control and separate, preview-only settlement components."""
import re
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal

from .model import ZERO, Reconciliation, identifier, money, norm
from . import period
from .xlsx import Cell, ReportError, Sheet

_TYPE = "Тип документа"
_REASON = "Обоснование для оплаты"
_GOODS = "К перечислению Продавцу за реализованный товар"
_SKU = "Код номенклатуры"
_REPORT = "Номер отчёта"
_REPORT_LABELS = {"номер отчета", "№ отчета", "номер отчета реализации", "№ отчета реализации"}
_REPORT_TYPE = "Тип отчёта"
_CONTROL = "К перечислению за товар"
_BASIS = "wb_goods_after_commission"
_RUB = {"руб.", "руб", "rub", "₽", "российский рубль"}
_GROUPS = ("sales", "returns", "logistics", "withholdings", "adjustments")
_REASONS = {
    "продажа": "sales", "возврат": "returns", "доставка": "logistics", "логистика": "logistics",
    "удержание": "withholdings", "удержания": "withholdings", "корректировка вв": "adjustments",
    "корректировка вознаграждения вайлдберриз (вв)": "adjustments", "корректировка": "adjustments",
}
_CHARGE_COLUMNS = {
    "услуги по доставке товара покупателю": "logistics",
    "удержания": "withholdings",
    "корректировка вознаграждения вайлдберриз (вв)": "adjustments",
}
_DELIVERY_DIRECTION_HEADERS = ("виды доставок, штрафов и корректировок вв",
                               "виды логистики, штрафов и корректировок", "вид логистики, штрафов и корректировок")
_DELIVERY_DIRECTIONS = {"к клиенту при продаже": "forward", "от клиента при возврате": "reverse"}
# Recognizable settlement components NOT explained by the five groups. Do not
# subtract commission/acquiring again: the goods column already includes them.
_OTHER_COSTS = {"хранение", "общая сумма штрафов", "платная приемка", "услуга по обработке товара",
                "стоимость участия в программе лояльности", "компенсация скидки по программе лояльности",
                "сумма, удержанная за начисленные баллы программы лояльности"}


@dataclass(frozen=True)
class Detail(Reconciliation):
    # group, source rows, rows with known signed contribution, known subtotal
    operations: tuple[tuple[str, int, int, Decimal], ...] = ()
    uncovered_rows: int = 0
    missing_charge_columns: tuple[str, ...] = ()


class _Operations:
    def __init__(self, header):
        self.charges = {}
        self.other = []
        self.currency = None
        for col, cell in header.items():
            label = norm(cell)
            if group := _CHARGE_COLUMNS.get(label):
                if group in self.charges:
                    raise ReportError("В детализации WB повторяется колонка суммы операции.")
                self.charges[group] = col
            elif label in _OTHER_COSTS:
                self.other.append(col)
            elif label == "валюта":
                if self.currency is not None:
                    raise ReportError("В детализации WB неоднозначная валюта.")
                self.currency = col
        self.rows = dict.fromkeys(_GROUPS, 0)
        self.known = self.rows.copy()
        self.amounts = dict.fromkeys(_GROUPS, ZERO)
        self.uncovered = 0

    def observe(self, row, kind, reason, signed_goods):
        if self.currency is not None and norm(row.get(self.currency)) not in _RUB:
            raise ReportError("В детализации WB не указана поддерживаемая валюта.")
        group = _REASONS.get(reason)
        amount = signed_goods
        raw_charges = {g: money(v) for g, c in self.charges.items()
                       if (v := row.get(c)) not in (None, "")}
        if not kind and group in raw_charges:
            raw = raw_charges[group]
            # A positive WB deduction is an expense, a negative withholding/VV
            # adjustment credits the seller. Do not guess a reversed delivery tariff.
            if group != "logistics" or raw >= 0:
                amount = -raw
        if group is not None:
            self.rows[group] += 1
            if amount is not None:
                self.known[group] += 1
                self.amounts[group] += amount
        if (amount is None or any(v and g != group for g, v in raw_charges.items())
                or any(money(row.get(c), blank=ZERO) != ZERO for c in self.other)):
            self.uncovered += 1

    def groups(self):
        return tuple((g, self.rows[g], self.known[g], self.amounts[g]) for g in _GROUPS)
_PERIOD_LABELS = {"период", "период отчета", "отчетный период"}
_START_LABELS = {"дата начала отчетного периода", "дата начала периода отчета", "дата начала отчета"}
_END_LABELS = {"дата конца отчетного периода", "дата окончания отчетного периода",
               "дата конца периода отчета", "дата окончания периода отчета",
               "дата конца отчета", "дата окончания отчета"}
_ISO_DAY = r"[0-9]{4}-[0-9]{2}-[0-9]{2}"
_STAMP = re.compile(_ISO_DAY + r"T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?"
                    r"(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])?")


def _document_day(sheet: Sheet, cell: Cell) -> str:
    value = sheet.source_date(cell)
    if isinstance(value, str):
        value = value.strip()
        try:
            if re.fullmatch(_ISO_DAY, value):
                return date.fromisoformat(value).isoformat()
            if re.fullmatch(r"[0-9]{2}\.[0-9]{2}\.[0-9]{4}", value):
                return datetime.strptime(value, "%d.%m.%Y").date().isoformat()
            if _STAMP.fullmatch(value):
                # The document's local day, not the UTC or browser day.
                return datetime.fromisoformat(value.replace("Z", "+00:00")).date().isoformat()
        except ValueError:
            pass
    raise period.PeriodUnclear(period.PeriodUnclear.message)


def _bound_cols(header, *, summary=False):
    # Bare start/end belong to a report only in the recognized summary table.
    starts = _START_LABELS | ({"дата начала"} if summary else set())
    ends = _END_LABELS | ({"дата конца"} if summary else set())
    lo, hi = ([c for c, v in header.items() if norm(v) in labels] for labels in (starts, ends))
    if not lo and not hi:
        return None
    if len(lo) != 1 or len(hi) != 1:
        raise period.PeriodUnclear(period.PeriodUnclear.message)
    return lo[0], hi[0]


def _bounds(sheet, lo, hi):
    start, end = _document_day(sheet, lo), _document_day(sheet, hi)
    if start > end:
        raise period.PeriodUnclear(period.PeriodUnclear.message)
    return start + "/" + end


def _detail_spans(sheet, start):
    spans, fields = set(), {}
    for _, row in sheet.rows[:start]:
        cells = [(c, v) for c, v in sorted(row.items()) if v not in (None, "")]
        if not cells:
            continue
        col, first = cells[0]
        label = norm(first).removesuffix(":").strip()
        if label in _START_LABELS | _END_LABELS:
            key = "start" if label in _START_LABELS else "end"
            if key in fields or len(cells) != 2 or cells[1][0] != col + 1:
                raise period.PeriodUnclear(period.PeriodUnclear.message)
            fields[key] = cells[1][1]
        else:
            # Only an exact declared range; not a month, operation-date filter,
            # issue date, or min/max dates from transactions.
            line = " ".join(norm(v) for _, v in cells)
            m = re.fullmatch(r"(?:период отчета|отчетный период|период)(?:\s*:\s*|\s+)(.+)", line)
            if m and not m[1].startswith("по дате ") and not re.fullmatch(r"[0-9]{4}-[0-9]{2}", m[1]):
                spans.add(period.span(m[1]))
    if fields:
        spans.add(_bounds(sheet, fields.get("start"), fields.get("end")))
    return spans


def _header(sheet: Sheet, required: tuple[str, ...]) -> tuple[int, dict[str, int]] | None:
    # Match the entire label: a slash or another amount class is not an alias.
    labels = {norm(name): name for name in required}
    labels.update(dict.fromkeys(_REPORT_LABELS, _REPORT))
    hit = None
    for index, (_, row) in enumerate(sheet.rows[:40]):
        fields = [(name, col) for col, cell in row.items() if (name := labels.get(norm(cell)))]
        cols = dict(fields)
        if all(name in cols for name in required):
            if hit is not None or len(cols) != len(fields):
                raise ReportError("В листе WB неоднозначные таблицы или колонки.")
            hit = index, cols
    return hit


def _report_number(cell: Cell) -> str:
    ref = identifier(cell)
    if not re.fullmatch(r"[1-9][0-9]{0,14}", ref):
        raise ReportError("Некорректный номер отчёта WB.")
    return ref


def _metadata_reference(sheet: Sheet, start: int) -> str | None:
    # Only an isolated label/value pair; no filenames, free text or nearby numbers.
    ref = None
    for _, row in sheet.rows[:start]:
        cells = {c: v for c, v in row.items() if v not in (None, "")}
        for col, value in cells.items():
            if norm(value).removesuffix(":") in _REPORT_LABELS:
                if ref is not None or len(cells) != 2 or col + 1 not in cells:
                    raise ReportError("Неоднозначный номер отчёта в детализации WB.")
                ref = _report_number(cells[col + 1])
    return ref


def reconcile_summary(sheet: Sheet) -> Reconciliation | None:
    hit = _header(sheet, (_REPORT, _REPORT_TYPE, _CONTROL))
    if hit is None:
        return None
    start, cols = hit
    goods = {}
    headers = sheet.rows[start][1]
    period_cols = [c for c, v in headers.items() if norm(v) in _PERIOD_LABELS]
    bounds = _bound_cols(headers, summary=True)
    statement_periods = []
    for _, row in sheet.rows[start + 1:]:
        if all(v in (None, "") for v in row.values()):
            continue
        if norm(row.get(cols[_REPORT_TYPE])) not in {"основной", "по выкупам"}:
            raise ReportError("Неподдерживаемый тип строки сводного отчёта WB.")
        ref = _report_number(row.get(cols[_REPORT]))
        if ref in goods:
            raise ReportError("В сводной таблице WB повторяется номер отчёта.")
        goods[ref] = money(row.get(cols[_CONTROL]))
        spans = [period.span(norm(row.get(c))) for c in period_cols if row.get(c) not in (None, "")]
        if bounds:
            spans.append(_bounds(sheet, row.get(bounds[0]), row.get(bounds[1])))
        period.compare(spans)
        statement_periods.extend((ref, p) for p in dict.fromkeys(spans))
    if not goods:
        raise ReportError("В сводной таблице WB нет отчётов для сверки.")
    return Reconciliation("wb_weekly_summary", "wb_goods_after_commission_control",
                          sum(goods.values(), ZERO), len(goods),
                          evidence=tuple((_BASIS, ref, amount) for ref, amount in goods.items()),
                          scope=next(iter(goods)) if len(goods) == 1 else None,
                          periods=_preamble_periods(sheet, start), statement_periods=tuple(statement_periods))


def _preamble_periods(sheet, start):
    return period.declarations(" ".join(str(v) for _, v in sorted(row.items()) if v not in (None, ""))
                               for _, row in sheet.rows[:start])


def _parse_detail(sheet: Sheet, *, require_goods: bool) -> Detail | None:
    hit = _header(sheet, (_TYPE, _REASON, _GOODS, _SKU))
    if hit is None:
        return None
    start, cols = hit
    ref = _metadata_reference(sheet, start)
    bounds = _bound_cols(sheet.rows[start][1])
    spans = _detail_spans(sheet, start)
    operations = _Operations(sheet.rows[start][1])
    total = ZERO
    counted = excluded = 0
    for _, row in sheet.rows[start + 1:]:
        if all(v in (None, "") for v in row.values()):
            continue
        if bounds:
            spans.add(_bounds(sheet, row.get(bounds[0]), row.get(bounds[1])))
            period.compare(spans)
        if _REPORT in cols:
            row_ref = _report_number(row.get(cols[_REPORT]))
            if ref is not None and ref != row_ref:
                raise ReportError("В детализации WB расходятся номера отчёта.")
            ref = row_ref
        kind = norm(row.get(cols[_TYPE]))
        reason = norm(row.get(cols[_REASON]))
        raw = row.get(cols[_GOODS])
        signed = None
        if reason in {"продажа", "возврат"}:
            if kind != reason:
                raise ReportError("В отчёте WB расходятся тип и основание продажи или возврата.")
            value = money(raw)
            if value < 0:
                raise ReportError("Отрицательная сумма продажи или возврата WB требует отдельной сверки.")
            signed = value if reason == "продажа" else -value
            total += signed
            counted += 1
        elif kind or reason:
            # Fees, adjustments and report totals are outside this metric.
            if (kind in {"продажа", "возврат"} or raw not in (None, "")) and money(raw) != ZERO:
                raise ReportError("В отчёте WB есть ненулевая сумма за товар с неподдерживаемой операцией.")
            excluded += 1
        else:
            raise ReportError("В детализации WB есть непустая строка без типа и основания операции.")
        operations.observe(row, kind, reason, signed)
    if not counted and (require_goods or not excluded):
        raise ReportError("В детализации WB нет строк продаж и возвратов для сверки.")
    period.compare(spans)
    declared = _preamble_periods(sheet, start) if ref else ()
    return Detail("wb_weekly_detail", _BASIS, total, counted, excluded, scope=ref,
                  evidence=((_BASIS, ref, total),) if ref and counted else (),
                  periods=(*declared, *(p for p in spans if p not in declared)) if ref else (),
                  statement_periods=tuple((ref, p) for p in spans) if ref else (),
                  operations=operations.groups(), uncovered_rows=operations.uncovered,
                  missing_charge_columns=tuple(g for g in _CHARGE_COLUMNS.values() if g not in operations.charges))


def reconcile(sheet: Sheet) -> Reconciliation | None:
    return _parse_detail(sheet, require_goods=True)

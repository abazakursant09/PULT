"""Public preview of WB's own weekly statement columns, not independent evidence."""
from dataclasses import replace

from . import period, wb
from .model import ZERO, Reconciliation, money, norm
from .xlsx import ReportError, Sheet

_BASE = (wb._REPORT, wb._REPORT_TYPE, wb._CONTROL)
_START, _END = "Дата начала", "Дата конца"
_SALES, _SETTLEMENT, _CURRENCY = "Продажа", "Итого к оплате", "Валюта"
_KINDS = {"основной": "Основной", "по выкупам": "По выкупам"}


def _detail_period(detail, summary):
    if not detail.scope:
        return None
    spans = [p for ref, p in detail.statement_periods if ref == detail.scope]
    period.compare(spans)
    if not spans or not spans[0]:
        return None  # Keep the number-only check. Never fill dates from the summary.
    if summary is not None:
        # A summary can veto the period of the SAME statement; never pair by dates alone.
        period.compare([spans[0], *(p for ref, p in summary.statement_periods if ref == detail.scope)])
    return spans[0]


def _explanation(detail: wb.Detail, summary, span):
    groups = {name: {"rows": rows, "known_rows": known, "known_amount": format(amount, ".2f") if known else None}
              for name, rows, known, amount in detail.operations}
    known = [amount for _, _, n, amount in detail.operations if n]
    explained = sum(known, ZERO) if known else None
    control = residual = None
    status = "no_control"
    if span and summary is not None:
        paired = [r for r in summary.statement_lines if r["statement"] == detail.scope
                  and r["start"] + "/" + r["end"] == span]
        if len(paired) > 1:
            raise ReportError("Неоднозначная база для разбора операций WB.")
        if paired:
            control = money(paired[0]["settlement"])
            residual = control - explained if explained is not None else None
            if (residual is None or detail.uncovered_rows or detail.missing_charge_columns
                    or not detail.rows or money(paired[0]["goods"]) != detail.total):
                status = "partial"
            else:
                status = "nonzero_residual" if residual else "zero_residual"
    return {"basis": "wb_statement_settlement", "groups": groups,
            "uncovered_rows": detail.uncovered_rows, "missing_charge_columns": detail.missing_charge_columns,
            "explained": format(explained, ".2f") if explained is not None else None,
            "control": format(control, ".2f") if control is not None else None,
            "residual": format(residual, ".2f") if residual is not None else None, "status": status}


def check_detail_period(by_form: dict[str, tuple[dict, Reconciliation]]) -> None:
    """Same-store batch hook. Publish previews, never promote a check or an amount."""
    entry = by_form.get("wb_weekly_detail")
    if not entry:
        return
    row, detail = entry
    summary = by_form["wb_weekly_summary"][1] if "wb_weekly_summary" in by_form else None
    span = _detail_period(detail, summary)
    if span:
        row["source_period"] = span
    if isinstance(detail, wb.Detail):
        row["wb_operations"] = _explanation(detail, summary, span)


def operation_preview(sheet: Sheet, summary_sheet: Sheet | None = None) -> dict | None:
    """Read-only breakdown, including fee-only sheets. Caller must group by store first."""
    detail = wb._parse_detail(sheet, require_goods=False)
    if detail is None:
        return None
    summary = None
    if summary_sheet is not None:
        summary = wb.reconcile_summary(summary_sheet)
        if summary is None:
            raise ReportError("Для разбора операций WB нужна недельная сводка.")
        summary = replace(summary, statement_lines=statement_lines(summary_sheet))
    return _explanation(detail, summary, _detail_period(detail, summary))


def statement_lines(sheet: Sheet) -> tuple[dict[str, str], ...]:
    """Return one allowlisted preview row per report, or () for a non-extended sheet.

    sales, goods and settlement are signed RUB amounts printed by the SAME source.
    No calculated payout, ledger entries, control status or seller metadata.
    """
    base = wb._header(sheet, _BASE)
    if base is None:
        return ()
    start, _ = base
    labels = {norm(cell) for cell in sheet.rows[start][1].values()}
    if not labels.intersection(map(norm, (_SALES, _START, _END))):
        return ()  # Legacy goods-only table may also have an unused payout column.
    full = wb._header(sheet, (*_BASE, _START, _END, _SALES, _SETTLEMENT, _CURRENCY))
    if full is None:
        raise ReportError("В расширенной сводке WB не хватает обязательных колонок.")
    _, cols = full
    lines = []
    seen = set()
    for _, row in sheet.rows[start + 1:]:
        if all(v in (None, "") for v in row.values()):
            continue
        ref = wb._report_number(row.get(cols[wb._REPORT]))
        if ref in seen:
            raise ReportError("В сводной таблице WB повторяется номер отчёта.")
        seen.add(ref)
        kind = _KINDS.get(norm(row.get(cols[wb._REPORT_TYPE])))
        if kind is None or norm(row.get(cols[_CURRENCY])) not in wb._RUB:
            raise ReportError("Не распознаны тип отчёта или валюта расширенной сводки WB.")
        first, last = wb._bounds(sheet, row.get(cols[_START]), row.get(cols[_END])).split("/")
        lines.append(dict(statement=ref, start=first, end=last, kind=kind,
                          sales=format(money(row.get(cols[_SALES])), ".2f"),
                          goods=format(money(row.get(cols[wb._CONTROL])), ".2f"),
                          settlement=format(money(row.get(cols[_SETTLEMENT])), ".2f")))
    if not lines:
        raise ReportError("В расширенной сводке WB нет строк отчётов.")
    return tuple(lines)

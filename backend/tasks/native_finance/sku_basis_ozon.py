"""Read-only SKU realization projection for a caller-bound Ozon store.

Current forms cannot establish platformResult: realization is not an expense
ledger, and even reconciled accrual totals and linked charges do not prove
complete SKU coverage or a non-overlapping bridge from realization to result.
"""

from collections import defaultdict
from decimal import Decimal

from . import explain_ozon as realization, ozon
from .financial_rules import money as rubles
from .model import headers, norm
from .ozon_sku_report import _OZ_BASIS, _ozon_rows
from .xlsx import ReportError


_EXPENSE_GAP = ("Сверьте исходный XLSX «По начислениям» за тот же закрытый месяц и магазин: "
                "нужны начисления и сторно, однозначно связанные с SKU, без повторного учёта. "
                "Неизвестные расходы не считаются нулевыми.")
_UNITS_GAP = "Количество для себестоимости не подтверждено обеими формами либо есть возврат."
_QUANTITY = {"кол-во", "количество", "количество, шт.", "количество, шт", "количество (шт.)"}


def _quantity_columns(sheet, head):
    top, bottom = sheet.rows[head - 1][1], sheet.rows[head][1]
    groups = sorted(c for c, value in top.items() if norm(value))
    columns = defaultdict(list)
    for c, value in bottom.items():
        if norm(value) in _QUANTITY:
            group = max((i for i in groups if i <= c), default=None)
            columns[norm(top.get(group))].append(c)
    sold, returned = columns["реализовано"], columns["возвращено клиентом"]
    return (sold[0], returned[0]) if len(sold) == len(returned) == 1 else None


def _count(value):
    # XLSX numeric cells are Decimal; do not coerce ambiguous text counts.
    if value in (None, ""):
        return 0
    if isinstance(value, Decimal) and value.is_finite() and 0 <= value <= 2**53 - 1 and value == value.to_integral_value():
        return int(value)
    return None


def _sold_without_returns(sheet, operations):
    head, amounts = next((i, cols) for i, (_, row) in enumerate(sheet.rows[:40])
                         if (cols := headers(row, (ozon._SALES, ozon._RETURNS)))
                         and i and norm(sheet.rows[i-1][1].get(cols[ozon._SALES])) == "реализовано"
                         and norm(sheet.rows[i-1][1].get(cols[ozon._RETURNS])) == "возвращено клиентом")
    columns = _quantity_columns(sheet, head)
    if not columns:
        return {}
    sold_col, return_col = columns
    accepted = {n for n, *_ in operations}
    sales_col, refunds_col = amounts[ozon._SALES], amounts[ozon._RETURNS]
    footer = False
    for i, (n, row) in enumerate(sheet.rows[head+1:]):
        if n in accepted or all(row.get(c) in (None, "") for c in columns):
            continue
        if i == 0 and n < operations[0][0] and all(
            row.get(c) in (str(c - 1), Decimal(c - 1)) for c in (*columns, sales_col, refunds_col)
        ):
            continue  # Official template column numbers, not operations.
        if (not footer and n > operations[-1][0] and row.get(sales_col) not in (None, "")
                and all(row.get(c) == sum(_count(op[4].get(c)) or 0 for op in operations)
                        for c in columns if row.get(c) not in (None, ""))):
            footer = True  # Quantity subtotal, never another movement.
            continue
        return {}  # Quantity outside recognized detail or a matching subtotal.
    sold_units, excluded = defaultdict(int), set()
    for _, sku, sales, returns, row in operations:
        sold, returned = _count(row.get(sold_col)), _count(row.get(return_col))
        if sold is None or returned is None or returned or returns or (sales and not sold) or not (sales or sold):
            excluded.add(sku)
        else:
            sold_units[sku] += sold
    return {sku: n for sku, n in sold_units.items() if sku not in excluded and 0 < n <= 2**53 - 1}


def build(books, store, *, selected_period=None):
    """Use parsed sheets after independent store binding; never bind from SKU or document ID."""
    if not store:
        return {"period": None, "rows": [], "note": "Магазин Ozon не подтверждён."}
    periods = defaultdict(dict)
    try:
        for sheets in books.values():
            matches = []
            for sheet in sheets:
                ops = []
                report = ozon.reconcile(sheet, operations=ops)
                if report is not None:
                    matches.append((sheet, report, ops))
                elif any(headers(row, (ozon._SALES, ozon._RETURNS)) for _, row in sheet.rows[:40]):
                    raise ReportError("Не удалось разобрать форму реализации Ozon.")
            if not matches:
                continue
            if len(matches) != 1:
                raise ReportError("В файле несколько таблиц реализации Ozon.")
            sheet, report, ops = matches[0]
            if selected_period is not None and report.scope != selected_period:
                continue
            docs = [ref for basis, ref, amount in report.evidence
                    if basis == ozon.DOCUMENT_BASIS and amount == report.total]
            if len(docs) != 1 or not report.scope or report.reported_total != report.total:
                raise ReportError("Не подтверждены документ, полный месяц или контрольный итог реализации Ozon.")
            group = periods[report.scope]
            if report.format in group:
                raise ReportError("За один месяц загружены разные версии одной формы реализации Ozon.")
            items = realization._items(sheet, report)
            group[report.format] = (docs[0], items, _ozon_rows(sheet, report, items),
                                    _sold_without_returns(sheet, ops))
    except ReportError as exc:
        return {"period": None, "rows": [], "note": str(exc)}

    period = max(periods, default=None)
    forms = periods.get(period, {})
    if forms.keys() != {realization._MONTHLY, realization._ORDER}:
        return {"period": period, "rows": [], "note": "Нужны обе сверенные формы реализации Ozon за один месяц."}
    md, monthly, monthly_refs, monthly_units = forms[realization._MONTHLY]
    od, orders, order_refs, order_units = forms[realization._ORDER]
    if md != od:
        return {"period": period, "rows": [], "note": "Формы реализации Ozon относятся к разным документам."}

    rows = []
    for sku in sorted(monthly.keys() & orders.keys()):
        if monthly[sku] != orders[sku]:  # Compare sales and returns before netting.
            continue
        sales, returns = monthly[sku]
        row = {"sku": sku, "realization": rubles(sales - returns), "realizationLabel": _OZ_BASIS,
               "realizationParts": {"sales": rubles(sales), "returns": rubles(returns)},
               "refs": [f"{part}: {ref}" for products in (monthly_refs, order_refs)
                        for part, ref in products[sku].sources.items()],
               "missing": [_EXPENSE_GAP]}
        if (units := monthly_units.get(sku)) is not None and units == order_units.get(sku):
            row["retainedUnits"] = units
        else:
            row["costBlocked"] = _UNITS_GAP
            row["missing"].append(_UNITS_GAP)
        rows.append(row)

    note = _EXPENSE_GAP
    if omitted := len(monthly.keys() | orders.keys()) - len(rows):
        note += f" Исключено SKU: {omitted}. Продажи или возвраты не совпали либо SKU отсутствует в одной форме."
    return {"period": period, "rows": rows, "note": note}

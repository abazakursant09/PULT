"""Source-only return evidence for Ozon's original realization forms.

The order layout has a posting number and shipment date, not a return event ID
or the actual sale date. Neither that layout nor the monthly summary supports
historical cost, stock recovery, or allocating accruals to individual returns.
"""

from collections import defaultdict
from hashlib import sha256

from . import ozon
from .model import ZERO, headers, norm
from .ozon_sku_report import _shop_id
from .sku_basis_ozon import _count, _quantity_columns
from .xlsx import ReportError


_NOTE = (
    "Суммы возвратов Ozon показаны по SKU за месяц только при совпадении продаж и возвратов в двух формах реализации. "
    "Начисления и удержания не подтверждают поступление в пригодный остаток."
)
_LINK_GAP = (
    "Нужна выгрузка операций Ozon с уникальным ID возврата, ссылкой на исходную строку продажи, "
    "фактической датой продажи и количеством проданных и возвращённых единиц. "
    "Номер и дата отправления этого не подтверждают."
)
_COMPONENT_GAP = " Продажи или возвраты по SKU не совпали в двух формах; равенства суммы нетто недостаточно."
_CONTROL_GAP = "Не удалось однозначно сверить исходные формы реализации Ozon."
_AMOUNT_LABEL = "Возвраты по формам реализации Ozon (не подтверждение движения денег)"


def _return_quantity_column(sheet):
    for i, (n, top) in enumerate(sheet.rows[:39], start=1):
        if i >= len(sheet.rows) or sheet.rows[i][0] != n + 1:
            continue
        amounts = headers(sheet.rows[i][1], (ozon._SALES, ozon._RETURNS))
        if (amounts and headers(top, (ozon._SKU, "Артикул", "Название товара"))
                and norm(top.get(amounts[ozon._SALES])) == "реализовано"
                and norm(top.get(amounts[ozon._RETURNS])) == "возвращено клиентом"):
            columns = _quantity_columns(sheet, i)
            return columns[1] if columns else None
    return None


def _components(operations):
    result = defaultdict(lambda: (ZERO, ZERO))
    for _, sku, sales, returns, _ in operations:
        sold, returned = result[sku]
        result[sku] = (sold + sales, returned + returns)
    return dict(result)


def _row(period, sku, digest, locator, refs, gap=_LINK_GAP):
    return {
        "key": "ozon-" + sha256(digest + locator.encode("utf-8")).hexdigest(),
        "sku": sku,
        "period": period,
        "refs": refs,
        "gap": gap,
    }


def build(books, store):
    """Project caller-bound parsed books without inferring sale/return links."""
    if not store:
        return {"note": "Магазин Ozon не подтверждён.", "rows": []}

    periods = defaultdict(dict)
    try:
        for raw, sheets in books.items():
            matches = []
            for sheet in sheets:
                # The caller binds originals without a shop label. Explicitly
                # foreign sheets do not contribute even if their identifiers match.
                if (shop := _shop_id(sheet)) is not None and shop != str(store):
                    continue
                operations = []
                report = ozon.reconcile(sheet, operations=operations)
                if report is not None:
                    matches.append((sheet, report, operations))
            if not matches:
                continue
            if len(matches) != 1:
                return {"note": _CONTROL_GAP, "rows": []}
            sheet, report, operations = matches[0]
            docs = [ref for basis, ref, amount in report.evidence
                    if basis == ozon.DOCUMENT_BASIS and amount == report.total]
            if len(docs) != 1 or report.format in periods[report.scope]:
                return {"note": _CONTROL_GAP, "rows": []}
            periods[report.scope][report.format] = (docs[0], raw, sheet, operations)
    except ReportError:
        return {"note": _CONTROL_GAP, "rows": []}

    rows = []
    for period, forms in sorted(periods.items()):
        if ozon.ORDER_VIEW not in forms:
            continue  # The monthly summary is not a second set of return rows.
        document, raw, sheet, operations = forms[ozon.ORDER_VIEW]
        monthly = forms.get("ozon_monthly_realization")
        if monthly and monthly[0] != document:
            return {"note": _CONTROL_GAP, "rows": []}
        monthly_ops = monthly[3] if monthly else ()
        monthly_components = _components(monthly_ops)
        order_components = _components(operations) if monthly else {}
        monthly_refs = defaultdict(list)
        for number, sku, _, refund, _ in monthly_ops:
            if refund:
                monthly_refs[sku].append(f"Месячный отчёт о реализации Ozon, {period}, строка {number}")

        order_returns = defaultdict(list)
        quantity_col = _return_quantity_column(sheet)
        for number, sku, _, refund, row in operations:
            # A positive returned quantity also locates a source row when no
            # refund amount is shown. Neither quantity nor money proves lineage.
            if refund or (_count(row.get(quantity_col)) or 0):
                order_returns[sku].append((number, f"Позаказный отчёт о реализации Ozon, {period}, строка {number}"))

        digest = sha256(raw).digest()
        for sku, refs in order_returns.items():
            gap = _LINK_GAP
            if monthly:
                components = order_components[sku]
                if monthly_components.get(sku) != components:
                    gap += _COMPONENT_GAP
                elif components[1] > 0:
                    # The group replaces its member rows; the reported refund
                    # basis is not an individual refund or a payment.
                    grouped = _row(period, sku, digest, f"sku:{sku}",
                                   [ref for _, ref in refs] + monthly_refs[sku])
                    grouped["amount"] = f"{-components[1]:,.2f}".translate(str.maketrans(",.", " ,")) + " ₽"
                    grouped["amountLabel"] = _AMOUNT_LABEL
                    rows.append(grouped)
                    continue
            rows.extend(_row(period, sku, digest, f"row:{n}", [ref], gap) for n, ref in refs)
    return {"note": _NOTE if rows else _NOTE + " Нет подтверждённых позаказных строк возврата.", "rows": rows}

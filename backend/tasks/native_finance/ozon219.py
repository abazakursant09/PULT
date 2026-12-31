"""Physical return rows from admitted Ozon order-level realization reports."""
from . import ozon
from .report_preview import _ozon_shop_id
from .return_basis_ozon import _return_quantity_column
from .sku_basis_ozon import _count, _quantity_columns
from .sku_charges import key
from .sku_logistics_ozon import _posting_column


def extract(books, preview, store, linked=None):
    if not store or (preview.get("intake") or {}).get("market", "ozon") != "ozon":
        return []
    result = []
    periods = set()
    for file_no, sheets in enumerate(books.values(), 1):
        for tab, sheet in enumerate(sheets, 1):
            if _ozon_shop_id(sheet) != store or sheet.reviewed_shop not in (None, store):
                continue
            operations = []
            report = ozon.reconcile(sheet, operations=operations)
            if not report or report.format != ozon.ORDER_VIEW:
                continue  # Neither monthly totals nor charges are additional return events.
            if (report.scope in periods or report.reported_total != report.total
                    or not any(ns == ozon.DOCUMENT_BASIS for ns, _, _ in report.evidence)):
                return []
            periods.add(report.scope)
            posting = _posting_column(sheet)
            quantity = _return_quantity_column(sheet)
            pairs=[p for i in range(1,len(sheet.rows)) if (p:=_quantity_columns(sheet,i))]
            for line, sku, sale, returned, row in operations:
                if linked is not None:
                    sold=_count(row.get(pairs[0][0])) if len(pairs)==1 else None
                    if sale or sold or sold is None:
                        linked.append(dict(kind='sale',id=f's:{file_no}:{tab}:{line}',
                                           order=key(row.get(posting)),sku=sku,qty=sold))
                qty = _count(row.get(quantity)) or None
                if not returned and not qty:
                    continue
                # A posting identifies a shipment, not a unique refund or its delivery costs.
                result.append(dict(
                    ref=f"Файл {file_no}, лист {tab}, строка {line}",
                    sku=sku, order=key(row.get(posting)), id=None, qty=qty,
                    amount=int(returned * 100) if returned else None,
                    label="Возврат по позаказному отчёту о реализации Ozon",
                    forward=None, reverse=None,
                ))
    return result

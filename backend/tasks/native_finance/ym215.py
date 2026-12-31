"""Row clues from admitted Yandex forms, not a stock movement ledger."""
from . import sku_basis_ym, yandex as ym
from .model import identifier, single_header
from .xlsx import ReportError


def _optional(value):
    try:
        return identifier(value)
    except ReportError:
        return None


def _fees(sheet):
    hit = single_header(sheet, (ym._STORE, ym._ACT))
    if not hit:
        return
    start, _ = hit
    header = sheet.rows[start][1]
    supply = ym._column(header, "Номер поставки на Маркете")
    item = ym._column(header, ym._SKU)
    if supply is None and item is None:
        return
    performed = ym._column(header, ym._SERVICE_DAY, ym._SERVICE_TIME)
    signed = {}
    ym._service_part(sheet, ym._Coverage(), signed_lines=signed)
    lines = {line for entries in signed.values() for line, _ in entries}
    for line, row in sheet.rows[start + 1:]:
        if line not in lines:
            continue
        batch, sku = _optional(row.get(supply)), _optional(row.get(item))
        if batch or sku:
            yield line, batch, sku, ym._performed_date(sheet, row.get(performed))


def evidence(books, preview):
    """Sale means a corroborated buyer credit; day belongs to the source event."""
    if (preview.get("intake") or {}).get("market", "yandex") != "yandex":
        return []
    basis = preview.get("skuBasis") or {}
    period = basis.get("period")
    refs = {(row["sku"], ref) for row in basis.get("rows", ()) for ref in row.get("refs", ())}
    result = []
    for file_no, sheets in enumerate(books.values(), 1):
        for tab, sheet in enumerate(sheets, 1):
            for line, batch, sku, day in _fees(sheet):
                ref = f"Файл {file_no}, лист {tab}, строка {line}"
                result.append(dict(batch=batch, sku=sku, day=day.isoformat() if day else None,
                                   qty=None, ref=ref, kind="fee"))
        if not period or not refs:
            continue
        for _, valid, day, key, source, kind, amount, tab, line in sku_basis_ym._transactions(sheets):
            if not (valid and day and day.isoformat()[:7] == period and None not in key
                    and source == sku_basis_ym._BUYER and kind == "начисление" and amount > 0):
                continue
            ref = f"«О платежах» {period}, лист {tab}, строка {line}"
            if (key[1], ref) in refs:
                result.append(dict(batch=None, sku=key[1], day=day.isoformat(),
                                   qty=None, ref=ref, kind="sale"))
    return result

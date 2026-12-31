"""Yandex financial clues, not a ledger of settled loss claims."""
from . import sku_basis_ym, yandex as ym
from .model import single_header
from .xlsx import ReportError


_CREDITS = {s for s in ym._OTHER_SOURCES if s.startswith("компенсация за ")}
_REVERSALS = {s for s in ym._REFUND_SOURCES if s.replace("возврат компенсации за ", "компенсация за ", 1) in _CREDITS}


def _clue(kind, value, tx, sku, file_no, tab, line, label):
    return dict(kind=kind, amount=int(abs(value) * 100), id=tx, case=None,
                sku=sku, parent=None, ref=f"Файл {file_no}, лист {tab}, строка {line}",
                label=label)


def _fees(sheets, file_no):
    for tab, sheet in enumerate(sheets, 1):
        signed = {}
        if ym._service_part(sheet, ym._Coverage(), signed_lines=signed) is None:
            continue
        start, _ = single_header(sheet, (ym._STORE, ym._ACT))
        col = ym._column(sheet.rows[start][1], ym._SKU)
        records = dict(sheet.rows)
        for label, entries in signed.items():
            for line, value in entries:
                if value:
                    sku = ym._payment_key(sheet, None, records[line].get(col), None, None)[1]
                    prefix = "Услуга" if value > 0 else "Отрицательная стоимость услуги"
                    yield _clue("review", value, None, sku, file_no, tab, line, f"{prefix}: {label}")


def extract(books, preview, store):
    """Keep service details separate from payment rows; amounts are not additive."""
    if not store or (preview.get("intake") or {}).get("market", "yandex") != "yandex":
        return []
    rows, seen = [], set()
    try:
        for file_no, sheets in enumerate(books.values(), 1):
            report = ym.parse_workbook(sheets)
            if report.external_store_id != store:
                return []
            if report.format == "ym_services":
                rows.extend(_fees(sheets, file_no))
                continue
            if report.format != "ym_netting":
                continue
            for tx, valid, _, key, source, action, value, tab, line in sku_basis_ym._transactions(sheets):
                if tx in seen:
                    return []
                seen.add(tx)
                if not value or source in (sku_basis_ym._BUYER, sku_basis_ym._RETURN):
                    continue
                if action == "начисление" and source in _CREDITS:
                    kind = "payment"
                elif action in ("возврат", "удержание") and source in _REVERSALS:
                    kind = "reversal"
                elif action in ("возврат", "удержание") or source in ym._OTHER_SOURCES:
                    # No supported source establishes a loss/damage debit.
                    kind = "review"
                else:
                    continue
                rows.append(_clue(kind, value, tx if valid else None, key[1], file_no,
                                  tab, line, source or action))
    except ReportError:
        return []
    return rows

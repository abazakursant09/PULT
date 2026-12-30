"""Buyer-payment reversals in admitted Yandex statements, not stock returns."""
from . import return_basis_ym as returns
from . import yandex as ym
from .xlsx import ReportError


def extract(books, preview, store):
    if not store or (preview.get("intake") or {}).get("market", "yandex") != "yandex":
        return []
    rows, seen = [], set()
    try:
        for file_no, sheets in enumerate(books.values(), 1):
            report = ym.parse_workbook(sheets)
            if report.external_store_id != store:
                return []
            if report.format != "ym_netting":
                continue
            for tx, valid, _, key, source, kind, value, tab, line in returns._transactions(sheets):
                if tx in seen:
                    return []  # Conflicting statements cannot establish unique events.
                seen.add(tx)
                if source != returns._RETURN or kind not in ("возврат", "удержание"):
                    continue
                # Payment keys do not identify returned units or individual freight charges.
                rows.append(dict(
                    ref=f"Файл {file_no}, лист {tab}, строка {line}",
                    sku=key[1], order=key[0], id=tx if valid else None, qty=None,
                    amount=int(abs(value) * 100) if valid and value else None,
                    label="Отчёт «О платежах»: возврат платежа покупателя",
                    forward=None, reverse=None,
                ))
    except ReportError:
        return []
    return rows

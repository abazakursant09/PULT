"""Ozon financial clues. Booking dates and billed services are not arrivals."""
from datetime import timedelta
from decimal import Decimal

from . import ozon
from .model import money, norm, single_header


_FEES = {"логистика", "обратная логистика", "размещение товаров на складе",
         "размещение на складе", "хранение", "комиссия за продажу", "оплата за клик",
         "кросс-докинг", "доставка грузоместа до точки приемки"}


def _clue(label, sku, qty, amount, day, ref, group=None):
    label = norm(label)
    if amount > 0 and label in ("сумма реализации", "выручка"):
        kind = "sale"
        if not (type(qty) in (int, Decimal) and 0 < qty <= 1000000 and qty == int(qty)):
            qty = None
    elif amount < 0 and (label in _FEES or group in ozon._SERVICE_GROUPS):
        kind, qty = "fee", None
    else:
        return
    yield dict(batch=None, sku=str(sku or "").strip() or None, day=day,
               qty=int(qty) if qty else None, ref=ref, kind=kind)


def _preview_rows(docs):
    for doc in docs:
        start = ozon._day(doc["month"])
        for offset, label, sku, qty, amount, line, *_ in doc["result"]:
            day = None
            if start and type(offset) is int and 1 <= offset <= doc.get("days", 366):
                day = (start + timedelta(days=offset - 1)).isoformat()
            ref = f"Начисления Ozon с {start} · строка {line}" if start and line else None
            yield from _clue(label, sku, qty, amount, day, ref)


def _sheet_rows(books):
    for file_no, sheets in enumerate(books.values(), 1):
        for tab, sheet in enumerate(sheets, 1):
            if not hasattr(sheet, "rows"):
                continue
            check = ozon.reconcile_accruals(sheet)
            if not check or check.reported_total not in (None, check.total):
                continue
            head, cols = single_header(sheet, (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND))
            header = sheet.rows[head][1]

            def column(names):
                hits = [i for i, value in header.items() if norm(value) in names]
                return hits[0] if len(hits) == 1 else None

            sku, units, final = column({"sku"}), column({"количество"}), column(ozon._FINAL)
            for line, row in sheet.rows[head + 1:]:
                if not row.get(cols[ozon._BOOKED]) or not row.get(cols[ozon._KIND]):
                    continue
                day = sheet.source_date(row[cols[ozon._BOOKED]])
                booked = ozon._day(norm(day)) if day else None
                ref = f"Начисления Ozon · файл {file_no}, лист {tab}, строка {line}"
                yield from _clue(row[cols[ozon._KIND]], row.get(sku), row.get(units),
                                 money(row[final]), booked.isoformat() if booked else None,
                                 ref, norm(row[cols[ozon._GROUP]]))


def evidence(books, preview) -> list:
    if not books or (preview.get("intake") or {}).get("market", "ozon") != "ozon":
        return []
    docs = (preview.get("comparison") or {}).get("reference388")
    # The comparison and underlying sheets describe the same physical lines.
    rows = list(_preview_rows(docs) if docs else _sheet_rows(books))
    if rows:
        return rows
    basis = preview.get("skuBasis") or {}
    if not basis.get("period"):
        return []
    for item in basis.get("rows", ()):
        qty = item.get("retainedUnits")
        refs = [r for r in item.get("refs", ()) if isinstance(r, str) and r.strip()]
        if item.get("sku") and refs and type(qty) is int and qty > 0:
            rows.append(dict(batch=None, sku=item["sku"], day=None, qty=qty,
                             ref="; ".join(refs), kind="sale"))
    return rows

"""Financial clues from admitted Ozon accruals, not a claims ledger."""
from . import ozon
from .model import money, norm, single_header
from .report_preview import _ozon_shop_id


def _kind(group, label, cents):
    # expense_audit recognises compensation and withholding, not the cause of a loss.
    if label == "компенсация":
        return "payment" if cents > 0 else "review"
    if label == "сторно компенсации":
        return "reversal" if cents < 0 else "review"
    # Free text can prompt review, never establish a loss or a payment link.
    text = f"{group} {label}"
    if any(word in text for word in ("компенсац", "удержани", "штраф", "утрат",
                                     "утер", "потер", "поврежд", "порч")):
        return "review"
    if cents < 0 and (group in ozon._SERVICE_GROUPS or label in (
            "комиссия за продажу", "логистика", "хранение", "размещение на складе",
            "размещение товаров на складе")):
        return "review"


def extract(books, preview, store):
    """Read physical rows once; comparison projections repeat the same bookings."""
    if not store or (preview.get("intake") or {}).get("market", "ozon") != "ozon":
        return []
    result = []
    for file_no, sheets in enumerate(books.values(), 1):
        for tab, sheet in enumerate(sheets, 1):
            if _ozon_shop_id(sheet) != store or sheet.reviewed_shop not in (None, store):
                continue
            check = ozon.reconcile_accruals(sheet)
            if not check or check.reported_total not in (None, check.total):
                continue
            head, cols = single_header(sheet, (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND))
            header = sheet.rows[head][1]
            final = next(c for c, name in header.items() if norm(name) in ozon._FINAL)
            skus = [c for c, name in header.items() if norm(name) == "sku"]
            for line, row in sheet.rows[head + 1:]:
                group = norm(row.get(cols[ozon._GROUP]))
                label = row.get(cols[ozon._KIND])
                if not group or not norm(label):
                    continue
                cents = int(money(row[final]) * 100)
                kind = _kind(group, norm(label), cents)
                if not cents or not kind:
                    continue
                sku = row.get(skus[0]) if len(skus) == 1 else None
                sku = str(sku).strip() if sku is not None else None
                # Ozon permits multiple lines per ID начисления, even identical ones.
                result.append(dict(kind=kind, amount=abs(cents), id=None, case=None,
                                   sku=sku or None,
                                   parent=None, label=label.strip(),
                                   ref=f"Начисления Ozon · файл {file_no}, лист {tab}, строка {line}"))
    return result

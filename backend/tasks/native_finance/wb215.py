"""WB finance clues only. Neither a statement number nor Srid identifies a lot."""

from . import wb
from .model import identifier, money, norm
from .sku_basis_wb import _GOODS, _positive_quantity
from .xlsx import ReportError


def _clue(kind, sku, ref, day=None, qty=None):
    return dict(batch=None, sku=sku, day=day, qty=qty, ref=ref, kind=kind)


def _positive(value):
    try:
        return money(value) > 0
    except ReportError:
        return False


def _detail(sheet, file_no, sheet_no):
    try:
        hit = wb._header(sheet, _GOODS)
    except ReportError:
        return
    if not hit:
        return
    head, cols = hit
    header = sheet.rows[head][1]

    def column(label):
        matches = [c for c, cell in header.items() if norm(cell) == label]
        return matches[0] if len(matches) == 1 else None

    sold = column("дата продажи")
    units = column("количество")
    booked = column("дата начисления логистики")
    charges = {c: norm(cell) for c, cell in header.items()
               if norm(cell) in wb._OTHER_COSTS or norm(cell) in wb._CHARGE_COLUMNS}
    for line, row in sheet.rows[head + 1:]:
        reason = norm(row.get(cols[wb._REASON]))
        doc = norm(row.get(cols[wb._TYPE]))
        try:
            sku = identifier(row.get(cols[wb._SKU]))
        except ReportError:
            sku = None
        ref = f"Файл {file_no}, лист {sheet_no}, строка {line}"
        if doc == reason == "продажа":
            yield _clue("sale", sku, ref, _day(sheet, row.get(sold)),
                        _positive_quantity(row.get(units)))
        fees = [label for c, label in charges.items()
                if row.get(c) not in (None, "") and _positive(row[c])]
        if fees:
            logistics = all(wb._CHARGE_COLUMNS.get(label) == "logistics" for label in fees)
            yield _clue("fee", sku, ref, _day(sheet, row.get(booked)) if logistics else None)


def _day(sheet, cell):
    try:
        return wb._document_day(sheet, cell)
    except ReportError:
        return None


def evidence(books, preview):
    """Use admitted detail rows first; never add aggregate units to detail units."""
    if not books or (preview.get("intake") or {}).get("market", "wildberries") != "wildberries":
        return []
    result = [clue for i, sheets in enumerate(books.values(), 1)
              for j, sheet in enumerate(sheets, 1) for clue in _detail(sheet, i, j)]
    sales = {r["sku"] for r in result if r["kind"] == "sale"}
    basis = preview.get("skuBasis") or {}
    if basis.get("period"):
        for row in basis.get("rows", ()):
            sku, qty = row.get("sku"), row.get("retainedUnits")
            ref = next((r for r in row.get("refs", ()) if isinstance(r, str) and r.strip()), None)
            if sku and sku not in sales and ref and type(qty) is int and qty > 0:
                result.append(_clue("sale", sku, ref, qty=qty))
    charged = {r["sku"] for r in result if r["kind"] == "fee"}
    for item in (preview.get("itemAudit") or {}).get("items", ()):
        sku = item.get("sku")
        if sku and sku not in charged and (item.get("fees") or {}).get("Хранение", 0) > 0:
            result.append(_clue("fee", sku, None))
    return result

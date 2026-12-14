"""Pure entry point for SKU analysis of seller-provided XLSX bytes.

No route, upload persistence, authentication, marketplace API, or network use.
"""

from . import note_ym
from .ozon_sku_charges import ozon_charges
from .ozon_sku_report import _ozon_groups, _ozon_movement, _shop_id
from .sku_movement import gap
from .sku_movement_adapters import wb_movement, ym_charges, ym_movement
from .xlsx import MAX_BYTES, ReportError, read_xlsx


def _ym_report(books):
    # Validate that the entire set belongs to one shop and that the recognised
    # forms, coverage, date scopes and references do not compete.
    note_ym._review(books, skip_foreign_only=True)
    payments, orders, services = [], [], []
    for book in books:
        sheets = read_xlsx(book)
        if not note_ym._looks_ym(sheets):
            continue
        report = note_ym.ym.parse_workbook(sheets)
        if report.format == "ym_netting":
            payments.append((report, sheets))
        elif report.format == "ym_orders":
            orders.append(report)
        elif report.format == "ym_services" and report.reported_total is not None:
            services.append((report, sheets))
    pay_reports = [r for r, _ in payments]
    left = note_ym.ex._buyer_refs(pay_reports)
    right = note_ym.ex._buyer_refs(orders)
    verified = (
        bool(left) and left == right and all(len(v) == 1 for v in left.values())
        and not any(r.incomplete_payment_links for r in (*pay_reports, *orders))
    )
    movement = ym_movement(payments, orders, verified)
    charges = ym_charges(payments, services, verified, movement.get("sku"))
    if charges is not None:
        movement["charges"] = charges
    return movement


def _ozon_report(books):
    groups, _, _, order_sheets = _ozon_groups(books)
    active = max(groups, default=None)
    movement, form_check = _ozon_movement(groups, active)
    sheets = [s for book in books for s in read_xlsx(book)] if groups else []
    selected = movement if movement.get("sku") else form_check or movement
    movement["charges"] = ozon_charges(selected, groups, order_sheets, sheets, _shop_id)
    return movement, form_check


def analyze_sku_reports(market: str, workbooks: list[bytes]) -> dict:
    """Return bounded, read-only report evidence; never a settlement or profit claim."""
    if market not in ("wb", "ozon", "ym"):
        raise ReportError("Неподдерживаемая площадка.")
    if (not isinstance(workbooks, list) or len(workbooks) > 32
            or any(not isinstance(raw, bytes) or len(raw) > MAX_BYTES for raw in workbooks)
            or sum(map(len, workbooks)) > 4 * MAX_BYTES):
        raise ReportError("Нужны исходные XLSX: до 32 файлов, до 10 МБ каждый и до 40 МБ вместе.")
    books = list(dict.fromkeys(workbooks))
    form_check = None
    try:
        if market == "wb":
            movement = wb_movement(books)
        elif market == "ym":
            movement = _ym_report(books)
        else:
            movement, form_check = _ozon_report(books)
    except ReportError:
        # A conflicting/incompatible source cannot leave partially accepted
        # fee rows behind. Do not expose source content through an error.
        movement = gap("Не удалось однозначно сверить комплект XLSX. Проверьте магазин, период и контрольные итоги.")
    return {"market": market, "files": len(books), "duplicates": len(workbooks) - len(books),
            "movement": movement, "formCheck": form_check}

"""Financial clues from admitted WB reports, not a register of loss claims."""
from collections import Counter

from . import wb, wb_weekly
from .model import ZERO, identifier, money, norm
from .return_basis_wb import _column, _id
from .sku_basis_wb import _GOODS, _body, _check_shop
from .xlsx import ReportError


def _sheet(sheet, store, source):
    detail = wb._header(sheet, _GOODS)
    table = detail or wb._header(sheet, wb_weekly._BASE)
    if not table:
        return
    head, cols = table
    body = _body(sheet, head)
    _check_shop(sheet, head, body, store)
    header = sheet.rows[head][1]
    currency = _column(header, "валюта")
    rrd = _column(header, "rrd id", "rrd_id", "rrdid")
    op = _column(header, "номер операции")
    article = _column(header, *wb._DELIVERY_DIRECTION_HEADERS, "виды логистики, штрафов и доплат")
    fine = _column(header, "общая сумма штрафов")
    fee = _column(header, "удержания") if detail else None
    shipping = _column(header, "услуги по доставке товара покупателю")
    for line, row in body:
        if currency is not None and norm(row.get(currency)) not in wb._RUB:
            continue
        operation = sku = None
        if detail:
            sku = _id(row.get(cols[wb._SKU]), r"[1-9][0-9]{0,19}")
            operation = _id(row.get(rrd), r"[1-9][0-9]{0,19}")
            if rrd is None and row.get(op) not in (None, ""):
                operation = identifier(row[op])
        penalty = money(row.get(fine), blank=ZERO)
        withheld = money(row.get(fee), blank=ZERO)
        label = norm(row.get(article)) if detail else ""
        ref = f"{source}, строка {line}"
        common = dict(id=operation, case=None, sku=sku, parent=None, ref=ref)
        if penalty:
            yield dict(common, kind="review", amount=int(abs(penalty) * 100),
                       label="Общая сумма штрафов")
        if not withheld or norm(row.get(cols[wb._TYPE])) in ("продажа", "возврат"):
            continue
        # Positive withholding is a debit. It does not establish a loss or
        # reversal, even if the category mentions damage.
        payment = (withheld < 0 and label == "компенсация ущерба" and not penalty
                   and wb._REASONS.get(norm(row.get(cols[wb._REASON]))) == "withholdings"
                   and not norm(row.get(cols[wb._TYPE]))
                   and not money(row.get(cols[wb._GOODS]), blank=ZERO)
                   and not money(row.get(shipping), blank=ZERO))
        yield dict(common, kind="payment" if payment else "review",
                   amount=int(abs(withheld) * 100),
                   label=str(row[article]).strip() if label else "Удержания")


def extract(books, preview, store):
    if not books or not store or (preview.get("intake") or {}).get("market", "wildberries") != "wildberries":
        return []
    clues = []
    for i, sheets in enumerate(books.values(), 1):
        for j, sheet in enumerate(sheets, 1):
            if sheet.reviewed_shop is not None and sheet.reviewed_shop != str(store):
                continue
            try:
                rows = list(_sheet(sheet, store, f"WB · файл {i}, лист {j}"))
            except ReportError:
                continue
            clues.extend(rows)
    counts = Counter(c["id"] for c in clues if c["id"])
    for clue in clues:
        if counts[clue["id"]] > 1:
            clue.update(id=None, kind="review")
    return clues

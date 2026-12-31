"""WB supplemental rows. Only track explicit WB return pairs, not warehouse receipt.

The existing stock label belongs to the synthetic 220 profile, not a verified
native warehouse export. Leave full realization reports to wb219.
"""
from . import wb
from .model import identifier, money, norm
from .return_basis_wb import _id, _srid
from .return_reasons import exact_day
from .sku_basis_wb import _positive_quantity
from .xlsx import ReportError, read_xlsx


_ARTICLE = "виды логистики, штрафов и корректировок"
_STOCK = "оприходование возврата на склад"
_DATES = {"дата возврата": "returned", "срок выплаты": "due", "дата отчёта": "asof"}
_BASE = {"srid", "код номенклатуры", "тип документа"}
_GOODS = "к перечислению продавцу за реализованный товар"


def _event(row, store, ref, sheet):
    if not store or identifier(row.get("id магазина")) != store:
        raise ReportError("Не подтверждён магазин WB.")
    order = _srid(row.get("srid"))
    sku = _id(row.get("код номенклатуры"), r"[1-9][0-9]{0,19}")
    op = _id(row.get("rrd id"), r"[1-9][0-9]{0,19}")
    if not (order and sku and op):
        raise ReportError("Не подтверждены Srid, номенклатура или RRD ID.")
    doc = norm(row.get("тип документа"))
    reason = norm(row.get("обоснование для оплаты"))
    article = norm(row.get(_ARTICLE))
    withheld = money(row.get("удержания"), blank=0)
    if any(money(row.get(field), blank=0) for field in
           ("общая сумма штрафов", "услуги по доставке товара покупателю")):
        raise ReportError("Смешанные операции WB.")
    if doc == reason == "возврат" and not (withheld or article):
        qty = _positive_quantity(row.get("количество"))
        if not qty:
            raise ReportError("Не подтверждено количество возврата.")
        return dict(kind="tracking", order=order, sku=sku, value=qty, ref=ref)
    if doc == _STOCK and not (withheld or article or reason):
        kind, value = "stock", _positive_quantity(row.get("количество"))
        if not value:
            raise ReportError("Не подтверждено количество поступления.")
    elif not doc and reason == "удержание" and article in ("компенсация ущерба", "сторно компенсации"):
        if norm(row.get("валюта")) not in wb._RUB:
            return None
        if article == "компенсация ущерба" and withheld < 0:
            kind = "payment"
        elif article == "сторно компенсации" and withheld > 0:
            kind = "reversal"
        else:
            return None
        value = int(abs(withheld) * 100)
    else:
        raise ReportError("Не подтверждён тип операции WB.")
    event = dict(order=order, sku=sku, kind=kind, value=value, id=op, ref=ref)
    for column, key in _DATES.items():
        day = exact_day(sheet.source_date(row.get(column)))
        if day:
            event[key] = day.isoformat()
    return event


def extract(raw: bytes, store: str, sheets=None) -> list[dict] | None:
    try:
        sheets = sheets if sheets is not None else read_xlsx(raw)
    except ReportError:
        return None
    events = []
    seen = set()
    recognized = False
    for index, sheet in enumerate(sheets, 1):
        columns = None
        for line, cells in sheet.rows:
            if columns is None:
                names = [norm(v) for v in cells.values()]
                if not _BASE.issubset(names) or _GOODS in names:
                    continue
                if not {"количество", _ARTICLE}.intersection(names):
                    continue
                if len(sheets) != 1:
                    return []
                recognized = True
                columns = {norm(v): c for c, v in cells.items() if norm(v)}
                if (len(columns) != sum(bool(name) for name in names)
                        or not {"id магазина", "rrd id"} <= columns.keys()):
                    return []
                if any([norm(v) for v in prior.values() if norm(v)] not in ([], ["wb"])
                       for n, prior in sheet.rows if n < line):
                    return []
                continue
            if not any(v not in (None, "") for v in cells.values()):
                continue
            if any(c not in columns.values() and v not in (None, "") for c, v in cells.items()):
                return []
            row = {name: cells.get(c) for name, c in columns.items()}
            try:
                event = _event(row, store, f"WB · лист {index}, строка {line}", sheet)
                op = identifier(row["rrd id"])
                if op in seen:
                    return []
                seen.add(op)
            except ReportError:
                return []
            if event:
                events.append(event)
    return events if recognized else None

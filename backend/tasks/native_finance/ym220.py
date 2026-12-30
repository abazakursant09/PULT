"""Offline YM movement checks. See docs/ym216.md for the limits of the layout.

The local reports establish identifiers and the return/non-buyout distinction,
not the exact stock movement export. A self-described quantity supports
review only; the stock path is reserved for the existing synthetic fixture.
"""
import re

from . import yandex as ym
from .model import identifier, norm
from .xlsx import ReportError, read_xlsx


_TITLE = "Движение товара"
_PROFILE = "Синтетический пример: оприходованные возвраты"
_FIELDS = (ym._STORE, ym._ORDER, ym._SKU, "Номер возврата", "Возврат или невыкуп",
           "Количество, шт.")


def _single(value):
    text = identifier(value)
    if any(c in text for c in ",;\r\n"):
        raise ReportError("Неоднозначная строка возврата.")
    return text


def extract(raw: bytes, store: str, sheets=None) -> list[dict] | None:
    try:
        sheets = sheets if sheets is not None else read_xlsx(raw)
    except ReportError:
        return None
    matches = [(i, sheet) for i, sheet in enumerate(sheets, 1)
               if sheet.rows and any(norm(v) == norm(_TITLE) for v in sheet.rows[0][1].values())]
    if not matches:
        return None
    if len(sheets) != 1 or not store:
        return []
    (tab, sheet), = matches
    rows = sheet.rows
    title = list(rows[0][1].values())
    synthetic = title == [_TITLE, _PROFILE]
    if len(rows) < 3 or (not synthetic and list(map(norm, title)) != [norm(_TITLE)]):
        return []
    header = rows[1][1]
    columns = {norm(v): c for c, v in header.items()}
    if len(columns) != len(header) or set(columns) != set(map(norm, _FIELDS)):
        return []
    events = {}
    try:
        for line, row in rows[2:]:
            shop, order, sku, number, kind, qty = (row.get(columns[norm(k)]) for k in _FIELDS)
            if row.keys() != header.keys() or ym._store_id(shop) != store:
                return []
            # Never accept a partial register containing non-buyouts.
            if norm(kind) != "возврат" or not re.fullmatch(r"[1-9][0-9]{0,8}", str(qty)):
                return []
            op = _single(number)
            order = ym._positive_id(order)
            if not order or op in events:
                return []
            event = dict(order=order, sku=_single(sku), kind="tracking",
                         value=int(qty), ref=f"Лист {tab}, строка {line}")
            if synthetic:
                event.update(kind="stock", id=op)
            events[op] = event
    except ReportError:
        return []
    return list(events.values())

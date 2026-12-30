"""Native Ozon return tracking is review evidence, not proof of restocking.

The explicit synthetic register uses local posting/SKU/quantity conventions
and check219 event IDs. Never infer a warehouse event from realization,
an inventory snapshot, or an accrual ID.
"""
from dataclasses import replace

from .cause222 import clean_cause
from .model import identifier, norm
from .ozon202 import _day
from .report_preview import _ozon_shop_id
from .sku_basis_ozon import _count
from .sku_charges import key
from .xlsx import ReportError, read_xlsx


_TITLE = "ozon · синтетический реестр оприходованных возвратов"
_FIELDS = {"номер отправления", "sku", "id возврата", "количество"}


_COMMON = {"номер отправления", "дата статуса", "дата возврата или отмены"}
_LAYOUTS = (("sku", "количество товаров", "статус"),
            ("ozon sku id", "количество возвращаемых товаров", "статус возврата"))


def _tracking(sheet, store):
    for i, (_, header) in enumerate(sheet.rows[:20]):
        cols = {norm(v): k for k, v in header.items()}
        if not _COMMON <= cols.keys():
            continue
        layouts = [fields for fields in _LAYOUTS if set(fields) & cols.keys()]
        if (len(layouts) != 1 or not set(layouts[0]) <= cols.keys()
                or len(cols) != len(header) or not store or sheet.reviewed_shop not in (None, store)
                or _ozon_shop_id(replace(sheet, rows=sheet.rows[:i])) != store):
            return []
        sku, qty, status = layouts[0]
        seen, events = set(), []
        for line, row in sheet.rows[i+1:]:
            if not row:
                continue
            if "тип возврата" in cols and norm(row.get(cols["тип возврата"])) != "клиентский возврат":
                return []
            try:
                order = key(identifier(row.get(cols["номер отправления"])))
                item = identifier(row.get(cols[sku]))
                started = _day(sheet, row.get(cols["дата возврата или отмены"]))
                changed = _day(sheet, row.get(cols["дата статуса"]))
            except ReportError:
                return []
            state = norm(row.get(cols[status]))
            num = _count(row.get(cols[qty]))
            # No return ID: even successive dated statuses may be separate returns.
            if (not order or not state or not num or changed < started
                    or (order, item) in seen or not row.keys() <= header.keys()):
                return []
            seen.add((order, item))
            events.append(dict(kind="tracking", sku=item, order=order, value=num,
                               ref=f"Лист 1, строка {line} · {state[:80]} · {num} шт. · "
                                   f"возврат или отмена: {started}, статус: {changed}"))
            reason = clean_cause(row.get(cols.get("причина возврата")))
            if reason:
                events[-1]["cause"] = reason
                if "тип возврата" in cols:
                    events[-1].update(started=str(started), customer=True)
        return events
    return None


def extract(raw: bytes, store: str, sheets=None) -> list[dict] | None:
    try:
        sheets = sheets if sheets is not None else read_xlsx(raw)
    except ReportError:
        return None
    if not any(s.rows and norm(s.rows[0][1].get(1)) == _TITLE for s in sheets):
        if len(sheets) == 1:
            return _tracking(sheets[0], store)
        return [] if any(_tracking(s, store) is not None for s in sheets) else None
    if len(sheets) != 1 or not store:
        return []
    sheet = sheets[0]
    if len(sheet.rows) < 4 or _ozon_shop_id(sheet) != store:
        return []
    (_, title), (_, shop), (_, header), *rows = sheet.rows
    if len(title) != 1 or norm(shop.get(1)) != "id магазина" or len(shop) != 2:
        return []
    cols = {norm(name): c for c, name in header.items()}
    if len(header) != len(_FIELDS) or cols.keys() != _FIELDS:
        return []

    events = []
    seen = set()
    for line, row in rows:
        if row.keys() != header.keys():
            return []
        try:
            order = key(identifier(row[cols["номер отправления"]]))
            sku = identifier(row[cols["sku"]])
            event_id = identifier(row[cols["id возврата"]])
        except ReportError:
            return []
        qty = _count(row[cols["количество"]])
        if not order or not qty or event_id in seen:
            return []
        seen.add(event_id)
        events.append(dict(order=order, sku=sku, kind="stock", value=qty, id=event_id,
                           ref=f"Лист 1, строка {line}"))
    return events

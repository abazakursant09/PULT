"""Physical WB return rows. A seller debit is not a customer refund."""
from collections import Counter

from . import return_basis_wb as returns
from . import sku_basis_wb as basis
from . import wb
from .model import money, norm
from .xlsx import ReportError


def extract(books, preview, store, linked=None):
    if not books or not store or (preview.get("intake") or {}).get("market", "wildberries") != "wildberries":
        return []
    events = []
    operations = Counter()
    sold=Counter()
    invalid=set()
    for file_no, sheets in enumerate(books.values(), 1):
        for sheet_no, sheet in enumerate(sheets, 1):
            if sheet.reviewed_shop is not None and sheet.reviewed_shop != str(store):
                continue
            try:
                hit = wb._header(sheet, basis._GOODS)
                if not hit:
                    continue
                head, cols = hit
                body = basis._body(sheet, head)
                basis._check_shop(sheet, head, body, store)
            except ReportError:
                continue
            header = sheet.rows[head][1]
            rrd = returns._column(header, "rrd id", "rrd_id", "rrdid")
            srid = returns._column(header, "srid")
            units = returns._column(header, "количество")
            currency = returns._column(header, "валюта")
            for number, row in body:
                op = returns._id(row.get(rrd), r"[1-9][0-9]{0,19}")
                if op:
                    operations[op] += 1
                if norm(row.get(cols[wb._TYPE])) == norm(row.get(cols[wb._REASON])) == "продажа":
                    sku=returns._id(row.get(cols[wb._SKU]), r"[1-9][0-9]{0,19}")
                    quantity=basis._positive_quantity(row.get(units))
                    if linked is not None:
                        linked.append(dict(kind='sale',id=op,order=returns._srid(row.get(srid)),sku=sku,qty=quantity))
                    if not quantity or not op or operations[op]>1:
                        invalid.add(sku)
                    else:
                        sold[sku]+=quantity
                if not (norm(row.get(cols[wb._TYPE])) == norm(row.get(cols[wb._REASON])) == "возврат"):
                    continue
                amount = None
                if currency is None or norm(row.get(currency)) in wb._RUB:
                    try:
                        value = money(row.get(cols[wb._GOODS]))
                    except ReportError:
                        pass
                    else:
                        if value > 0:
                            amount = int(value * 100)
                reason=returns.reason_cells(header,row,f"WB · строка {number}")
                events.append(dict(
                    **({'cause':reason.title} if reason and reason.title else {}),
                    ref=f"Файл {file_no}, лист {sheet_no}, строка {number}",
                    sku=returns._id(row.get(cols[wb._SKU]), r"[1-9][0-9]{0,19}"),
                    order=returns._srid(row.get(srid)), id=op,
                    qty=basis._positive_quantity(row.get(units)), amount=amount,
                    label=returns._LABEL, forward=None, reverse=None,
                ))
    # A repeated operation, even on a sale, invalidates the financial identity.
    # Srid alone cannot allocate logistics between partial returns.
    for event in events:
        event['salesCheck']=None if event['sku'] in invalid else sold.get(event['sku'])
        if operations[event["id"]] != 1:
            event.update(id=None, amount=None)
    return events

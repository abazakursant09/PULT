"""Strict, preview-only WB candidates, not an assertion that the seller ran no promotion."""
from collections import Counter, defaultdict
from datetime import date
from hashlib import sha256
import json

from . import explain_wb, sku_basis_wb, wb, wb_weekly
from .model import ZERO, money, norm
from .xlsx import ReportError


def _fingerprint(events):
    # Row positions may move; economic evidence is tied to stable RRD IDs.
    # Only the digest is returned, never the underlying order identifiers.
    return sha256(json.dumps(sorted(events), separators=(",", ":")).encode()).hexdigest()


def _report_evidence(source, events, summary_rows, store):
    row = dict(document=source, start=events[0][1][:10], end=events[0][1][-10:],
               hash=_fingerprint([entry[0] for entry in events]),
               refs=[f"Сводка WB № {source}, строка {summary_rows[source]}",
                     *sorted({entry[2] for entry in events})[:6]])
    # Never infer a missing operation from a truncated list. Large reports
    # still have a digest, but no row-by-row diagnostic.
    if len(events) <= 64:
        row["operations"] = sorted([
            dict(key=_fingerprint([("wb-regular-op", str(store), operation)]), kind=kind,
                 basis=_fingerprint([(kind, sale_operation, units)]),
                 amount=str(int((-1 if kind == "reverse" else 1) * money(amount) * 100)), ref=ref)
            for (kind, operation, sale_operation, units, amount), _, ref in events
        ], key=lambda op: op["key"])
    return row


def build_regular_periods(books, lines, details, fee_checked, linked_returns, *, through, store,
                          verified_campaign_fee_refs=()):
    controls, summary_rows, by_scope = {}, {}, defaultdict(list)
    kinds = defaultdict(set)
    for line in lines:
        if line.campaign_id and line.role == "продажа" and line.sku:
            kinds[line.sku, line.campaign_id].add(line.kind)
    eligible = defaultdict(list)
    for (sku, campaign), report_kinds in sorted(kinds.items()):
        if report_kinds == {"основной"}:
            eligible[sku].append(campaign)
    for book in books.values():
        for sheet in book:
            statements = wb_weekly.statement_lines(sheet)
            if not statements:
                continue
            head, _ = wb._header(sheet, wb_weekly._BASE)
            for record, (row_no, row) in zip(statements, sku_basis_wb._body(sheet, head), strict=True):
                summary_rows[record["statement"]] = row_no
                summary = explain_wb._COSTS[1:] + ("Прочие удержания/выплаты",)
                try:
                    columns = [[c for c, value in sheet.rows[head][1].items() if norm(value) == norm(name)] for name in (*summary, "Валюта")]
                    if not all(len(col) == 1 for col in columns) or norm(row.get(columns[-1][0])) not in wb._RUB:
                        continue
                    if any(money(row.get(col[0])) != ZERO for col in columns[:-1]):
                        continue
                    controls[record["statement"]] = (row_no, money(record["settlement"]))
                except ReportError:
                    continue
    operations = Counter(line.operation for line in lines if line.operation)
    identities = Counter((line.sku, line.srid) for line in lines if line.role == "продажа" and line.srid)
    uncertain = {(line.sku, line.srid) for line in lines
                 if line.role == "unclear" or (line.role == "возврат" and not line.identity)}
    unknown_fees = {(line.sku, line.srid) for line in lines
                    if (line.other_candidate and line.ref not in verified_campaign_fee_refs) or line.delivery_kind == "unknown"
                    or (line.delivery_kind is not None and not line.identity)}
    ship, reverse, refunds = defaultdict(list), defaultdict(list), defaultdict(list)
    orphans = defaultdict(str)
    spans = defaultdict(set)
    for line in lines:
        spans[line.span].add(line.doc)
        if line.role == "продажа" and line.sku in eligible:
            by_scope[line.doc, line.sku].append(line)
        if line.delivery_kind == "forward" and line.sku and line.srid:
            ship[line.sku, line.srid].append(line)
        if line.delivery_kind == "reverse" and line.sku and line.srid:
            reverse[line.sku, line.srid].append(line)
            if not identities[line.sku, line.srid]:
                orphans[line.sku] = max(orphans[line.sku], line.span[-10:])
        if line.role == "возврат":
            refunds[line.sku, line.srid].append(line)
            if line.sku and line.srid and not identities[line.sku, line.srid]:
                orphans[line.sku] = max(orphans[line.sku], line.span[-10:])

    def ambiguous(keys, sale):
        return any((sku, srid) in keys for sku in (None, sale.sku) for srid in (None, sale.srid))

    result = []
    for (doc, sku), sales in sorted(by_scope.items()):
        span = sales[0].span
        start, end = map(date.fromisoformat, span.split("/"))
        row = dict(sku=sku, start=start.isoformat(), end=end.isoformat(), document=doc,
                   campaignIds=eligible[sku])
        if sales[0].kind != "основной" or start.weekday() != 0 or (end-start).days != 6 or spans[span] != {doc}:
            row["gap"] = "scope"
        elif any(not sale.no_promo_markers for sale in sales):
            row["gap"] = "promo"
        elif doc not in controls or any(doc not in group for group in fee_checked.values()):
            row["gap"] = "expenses"
        else:
            report = details[doc][0]
            row_no, settlement = controls[doc]
            delivery = next(net for label, _, _, net in report.operations if label == "logistics")
            if (report.uncovered_rows or report.total + delivery != settlement or
                any(n or net for label, n, _, net in report.operations if label not in {"sales", "returns", "logistics"})):
                row["gap"] = "expenses"
            else:
                days, refunded_days = Counter(), Counter()
                refs, refund_refs = [], []
                post_sale_docs = set()
                original_events, later_events = [], defaultdict(list)
                balance = ZERO
                refunds_amount = reverse_amount = ZERO
                for sale in sales:
                    key = (sku, sale.srid)
                    shipping = ship.get(key, [])
                    if (not sale.srid or identities[key] != 1 or operations[sale.operation] != 1
                            or not sale.units or sale.amount is None or sale.amount < ZERO
                            or not sale.sold_on or not row["start"] <= sale.sold_on <= row["end"]
                            or orphans[sku] >= row["start"]
                            or ambiguous(uncertain, sale) or ambiguous(unknown_fees, sale)):
                        row["gap"] = "operations"
                        break
                    if (len(shipping) != 1 or shipping[0].doc != doc or shipping[0].campaign_id
                            or shipping[0].campaign_unclear or operations[shipping[0].operation] != 1
                            or shipping[0].delivery_amount is None or shipping[0].delivery_amount < ZERO):
                        row["gap"] = "expenses"
                        break
                    related = refunds[key]
                    back = reverse[key]
                    if any(linked_returns.get(refund.ref) is not sale or refund.amount is None or refund.amount > ZERO
                           or refund.campaign_id or refund.campaign_unclear for refund in related):
                        row["gap"] = "returns"
                        break
                    # Srid identifies the order position, not an individual
                    # reverse shipment. Count closed groups only, by report:
                    # never pair a different week's shipping row by guess.
                    if (Counter(charge.doc for charge in back) != Counter(refund.doc for refund in related)
                            or any(charge.identity != sale.identity or charge.doc not in fee_checked["logistics"]
                                   or operations[charge.operation] != 1 or charge.campaign_id or charge.campaign_unclear
                                   or charge.delivery_amount is None or charge.delivery_amount < ZERO
                                   for charge in back)):
                        row["gap"] = "reverse"
                        break
                    days[sale.sold_on] += sale.units
                    refund_cost = -sum((refund.amount for refund in related), ZERO)
                    return_shipping = sum((charge.delivery_amount for charge in back), ZERO)
                    refunded_days[sale.sold_on] += sum(refund.units for refund in related)
                    balance += sale.amount - shipping[0].delivery_amount - refund_cost - return_shipping
                    refunds_amount += refund_cost
                    reverse_amount += return_shipping
                    refs.extend([sale.ref, shipping[0].ref])
                    refund_refs.extend([*(refund.ref for refund in related), *(charge.ref for charge in back)])
                    post_sale_docs.update(refund.doc for refund in related if refund.doc != doc)
                    original_events.append((sale.operation, sale.sku, sale.srid, sale.sold_on, sale.units,
                                            format(sale.amount, ".2f"), shipping[0].operation,
                                            format(shipping[0].delivery_amount, ".2f")))
                    for refund in related:
                        later_events[refund.doc].append((
                            ("return", refund.operation, sale.operation, refund.units, format(refund.amount, ".2f")),
                            refund.span, refund.ref))
                    for charge in back:
                        later_events[charge.doc].append((
                            ("reverse", charge.operation, sale.operation, 0, format(charge.delivery_amount, ".2f")),
                            charge.span, charge.ref))
                if "gap" not in row:
                    day_rows = [dict(date=day, units=n, **({"returnedUnits": refunded_days[day]} if refunded_days[day] else {}))
                                for day, n in sorted(days.items())]
                    later_controls = [f"Сводка WB № {source}, строка {summary_rows[source]}"
                                      for source in sorted(post_sale_docs)]
                    sample = refs[:4] + later_controls[:2] + refund_refs[:4] if refund_refs else refs[:10]
                    row.update(beforeCost=explain_wb._rub(balance) + " ₽",
                               days=day_rows, refs=[f"Сводка WB № {doc}, строка {row_no}", *sample],
                               refCount=len(refs) + len(refund_refs) + len(later_controls) + 1)
                    row["proof"] = dict(through=through, sales=_fingerprint(original_events), reports=[
                        _report_evidence(source, events, summary_rows, store)
                        for source, events in sorted(later_events.items())])
                    if refund_refs:
                        row["returns"] = dict(units=sum(refunded_days.values()),
                                              deduction=explain_wb._rub(refunds_amount) + " ₽",
                                              reverse=explain_wb._rub(reverse_amount) + " ₽")
        result.append(row)
    return result

"""WB goods net already includes commission; only independently controlled delivery is subtracted."""
from collections import Counter, defaultdict

from . import return_basis_wb as returns, sku_basis_wb as wb
from .financial_rules import Z
from .return_trend import ReturnEvent, ReturnExpense, emit
from .sku_logistics import Fee, project
from .xlsx import ReportError


def build(books, store, basis, *, trend=None):
    next_file = ("Сверьте недельную сводку и детализации WB выбранного периода: "
                 "нужны совпавшая стоимость доставки, SKU, Srid, уникальный RRD ID и направление операции.")
    if not basis["rows"]:
        return project(basis, {}, [], set(), basis.get("note") or next_file)
    try:
        summaries, details = wb._read_documents(books, store)
        scope = wb._scope(summaries, details)
        lines = list(returns._lines(summaries, details))
    except ReportError:
        return project(basis, {}, [], {None}, next_file)
    controls = returns._fee_controls(books, details)
    operations = Counter(line.operation for line in lines if line.operation)
    original_by_rrd = {l.operation:l for l in lines if l.delivery_kind=="reverse" and l.operation and
                       operations[l.operation]==1 and l.delivery_amount is not None and l.delivery_amount>Z}
    reversals = defaultdict(lambda: Z)
    for line in lines:
        if line.delivery_kind=="reverse-credit" and line.reversed_rrd and line.delivery_amount is not None:
            reversals[line.reversed_rrd] += abs(line.delivery_amount)
    matched_credits, reconciled_credits = {}, defaultdict(list)
    for line in lines:
        if line.delivery_kind != "reverse-credit":
            continue
        original = original_by_rrd.get(line.reversed_rrd)
        if (original and original.identity is not None and original.identity==line.identity
                and line.operation and operations[line.operation]==1
                and line.delivery_amount is not None and line.delivery_amount<Z
                and original.delivery_booked is not None and line.delivery_booked is not None
                and original.delivery_booked<=line.delivery_booked and reversals[original.operation]<=original.delivery_amount):
            matched_credits[line.operation] = original
            reconciled_credits[line.doc].append(line.delivery_amount)
    checked = (returns._fee_controls(books, details, delivery_corrections=reconciled_credits)["logistics"]
               if reconciled_credits else controls["logistics"])
    linked = {}
    returns._project(lines, store, scope[:10], None, controls, linked_returns=linked)
    sells, refunds = defaultdict(list), defaultdict(list)
    blocked, events = set(), defaultdict(set)
    fees, unmatched = [], 0
    risk = defaultdict(set)
    return_events, return_expenses = defaultdict(list), defaultdict(list)
    by_ref = {}
    if checked != details.keys():
        blocked.add(None)
        missing = "; ".join(f"№ {doc} · {summaries[doc][0]} — {summaries[doc][1]}" for doc in sorted(details.keys() - checked))
        next_file = f"Сверьте стоимость доставки с недельной сводкой: {missing}. " + next_file
    for line in lines:
        if line.role not in {"продажа", "возврат"}:
            continue
        direct = line.role == "продажа"
        distinct = bool(line.operation and operations[line.operation] == 1 and line.identity)
        if distinct and (direct or line.ref in linked):
            events[line.sku].add((line.identity, "forward" if direct else "reverse"))
            (sells if direct else refunds)[line.identity].append(line)
        else:
            blocked.add(line.sku)
            if not direct:
                risk[line.span].add(line.sku)
        if not direct and line.ref in linked and distinct:
            fact = ReturnEvent(line.sku, (line.operation,), linked[line.ref].identity, line.span,
                               abs(line.amount), f"{line.ref} · период возврата {line.span}",
                               line.return_reason, line.returned_on if line.returned_on and
                               linked[line.ref].sold_on <= line.returned_on.isoformat() else None)
            by_ref[line.ref] = fact
            return_events[line.span].append(fact)
    for line in lines:
        kind = line.delivery_kind
        if kind is None:
            continue
        is_credit = kind == "reverse-credit"
        original = matched_credits.get(line.operation) if is_credit else None
        if is_credit:
            kind = "reverse"
        signed = line.delivery_amount is not None and (
            original is not None and original.doc in checked if is_credit else line.delivery_amount>=Z)
        goods = (sells if kind == "forward" else refunds).get(line.identity, [])
        if (kind not in {"forward", "reverse"} or len(goods) != 1 or line.span < goods[0].span
                or len(sells.get(line.identity, [])) != 1
                or not line.operation or operations[line.operation] != 1 or line.doc not in checked
                or not signed):
            blocked.add(line.sku if len(goods) == 1 else None)
            if kind != "forward":
                risk[line.span].add(line.sku if len(goods) == 1 else None)
            unmatched += 1
            continue
        sale = sells[line.identity][0]
        refs = [f"{line.ref} · период начисления {line.span}", f"{sale.ref} · период продажи {sale.span}"]
        if original:
            refs.append(f"{original.ref} · исходное начисление")
        if kind == "reverse":
            refs.append(f"{goods[0].ref} · период возврата {goods[0].span}")
            charge_ref = f"{refs[0]}; исходное начисление: {original.ref}" if original else refs[0]
            return_expenses[line.span].append(ReturnExpense(by_ref[goods[0].ref], line.span, line.delivery_amount, charge_ref,
                                                           line.delivery_booked))
        fees.append(Fee(line.sku, line.identity, kind, line.delivery_amount, tuple(refs)))
    if trend is not None:
        docs = defaultdict(set)
        for doc, (a, b, _, _) in summaries.items():
            docs[f"{a}/{b}"].add(doc)
        for span, required in sorted(docs.items()):
            emit(trend, span, "неделя отчёта WB", return_events[span], return_expenses[span], risk[span],
                 complete=required <= checked)
    return project(basis, events, fees, blocked, next_file, unmatched=unmatched)

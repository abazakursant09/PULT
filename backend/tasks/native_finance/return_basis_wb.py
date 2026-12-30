"""Read-only WB return evidence from store-bound weekly reports and details."""

from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from functools import cache
from hashlib import sha256
import json
import re

from . import explain_wb, period, sku_basis_wb, wb, wb_weekly
from .model import ZERO, identifier, money, norm
from .return_reasons import Reason, exact_day, reason_cells, source_column
from .xlsx import ReportError


_LABEL = "Удержание WB за возвращённый товар после комиссии WB (не возврат денег покупателю)"
_NOTE = ("Детализация WB показывает удержание за товар после комиссии, а не возврат денег покупателю. "
         "Комиссия повторно не вычитается. Подтверждённое количество не означает поступление на склад.")
_MATCH = "Не найдена единственная исходная продажа в том же типе отчёта по SKU и Srid."
_OPERATION = "Не подтверждён уникальный RRD ID операции возврата."
_FACTS = "Не подтверждены точная дата продажи или количество проданных и возвращённых единиц."
_PRIOR = "В сверенных детализациях есть операции, которые могут изменить накопленное количество возвратов."
_EXCESS = "Сумма единиц по возвратам превышает количество исходной продажи."
_CAMPAIGN_HEADER = "id собственной акции продавца с дополнительной скидкой"
_PROMO_ZERO = ("размер дополнительной скидки по собственной акции продавца, %",
               "скидка за промокод, %")
# Shared evidence needs an affirmative category, not just a label that is
# absent from the legacy SKU-linked fee exclusion list.
_SHARED_FEE_CATEGORIES = {"удержание за нарушение условий", "компенсация ущерба"}


@dataclass(frozen=True)
class _Line:
    doc: str
    number: int
    kind: str
    span: str
    role: str
    sku: str | None
    srid: str | None
    operation: str | None
    units: int | None
    sold_on: str | None
    amount: Decimal | None
    campaign_id: str | None
    campaign_unclear: bool
    delivery_kind: str | None
    delivery_amount: Decimal | None
    other_amount: Decimal | None
    other_candidate: bool
    no_promo_markers: bool = False
    campaign_only_fee: bool = False
    return_reason: Reason | None = None
    returned_on: date | None = None
    delivery_booked: date | None = None
    reversed_rrd: str | None = None

    @property
    def identity(self):
        return (self.kind, self.sku, self.srid) if self.sku and self.srid else None

    @property
    def ref(self):
        return f"Детализация WB № {self.doc}, строки {self.number}"


def _column(header, *names):
    cols = [c for c, value in header.items() if norm(value) in names]
    return cols[0] if len(cols) == 1 else None


def _id(value, pattern):
    try:
        value = identifier(value)
    except ReportError:
        return None
    return value if re.fullmatch(pattern, value) else None


def _sold_on(sheet, value):
    try:
        return wb._document_day(sheet, value)
    except period.PeriodUnclear:
        return None


def _srid(value):
    # Preserve the ID as written; do not reconstruct an Excel-coerced order ID.
    if not isinstance(value, str) or value.strip().casefold() in {"0", "-", "null", "none"}:
        return None
    return _id(value, r"[A-Za-z0-9._:-]{1,128}")


def _lines(summaries, details):
    for doc, (_, sheet, head, cols, body) in sorted(details.items()):
        first, last, kind, _ = summaries[doc]
        header = sheet.rows[head][1]
        sku_col = cols[wb._SKU]
        srid_col = _column(header, "srid")
        # A worksheet row number, order ID, or barcode is not a finance operation ID.
        operation_col = _column(header, "rrd id", "rrd_id", "rrdid")
        quantity_col = _column(header, "количество")
        sold_col = _column(header, "дата продажи")
        returned_col = source_column(header, "Дата возврата")
        booked_col = source_column(header, "Дата начисления логистики")
        reversal_col = source_column(header, "RRD ID исходной логистики")
        shipping_col = _column(header, "услуги по доставке товара покупателю")
        direction_col = _column(header, *wb._DELIVERY_DIRECTION_HEADERS)
        withholding_col = _column(header, "удержания")
        campaign_cols = [c for c, value in header.items() if norm(value) == _CAMPAIGN_HEADER]
        promo_code = _column(header, "id промокода")
        promo_discounts = [_column(header, name) for name in _PROMO_ZERO]
        def explicit_zero(value):
            return bool(re.fullmatch(r"0+(?:[,.]0+)?", str(value).strip()))
        def absent_id(value):
            return value is None or value == "" or explicit_zero(value)
        for number, row in body:
            role = norm(row.get(cols[wb._REASON]))
            details_label = norm(row.get(direction_col))
            raw_shipping = row.get(shipping_col)
            delivery_kind, delivery_amount = None, None
            if wb._REASONS.get(role) == "logistics":
                delivery_kind = wb._DELIVERY_DIRECTIONS.get(details_label, "unknown")
                if details_label == "сторно от клиента при возврате":
                    delivery_kind = "reverse-credit"
                if not norm(row.get(cols[wb._TYPE])) and raw_shipping not in (None, ""):
                    delivery_amount = money(raw_shipping)
            elif ("доставк" in role or "логистик" in role or
                  (raw_shipping not in (None, "") and money(raw_shipping) != ZERO)):
                delivery_kind = "unknown"
            is_withholding = wb._REASONS.get(role) == "withholdings"
            raw_other = row.get(withholding_col)
            other_candidate = is_withholding or (raw_other not in (None, "") and money(raw_other) != ZERO)
            # Only a standalone signed operation. Never read fee/discount
            # columns on a goods row as independent charges.
            other_amount = (money(raw_other) if is_withholding and not norm(row.get(cols[wb._TYPE]))
                            and raw_other not in (None, "") and delivery_kind is None and details_label
                            and not re.search(r"комисси|эквайр|\bквв\b|\bвв\b|логистик|доставк|коррек|\bсторно\b|вознагражден",
                                              details_label) else None)
            if role not in {"продажа", "возврат"}:
                # Only a plain fee cannot represent a change to the goods quantities.
                if (not norm(row.get(cols[wb._TYPE]))
                        and wb._REASONS.get(role) in {"logistics", "withholdings"}):
                    role = "fee"
                else:
                    role = "unclear"
            campaign_raw = row.get(campaign_cols[0]) if len(campaign_cols) == 1 else None
            campaign_id = _id(campaign_raw, r"[1-9][0-9]{0,19}")
            campaign_unclear = len(campaign_cols) > 1 or (campaign_id is None and norm(campaign_raw) not in {"", "0"})
            campaign_only_fee = (
                bool(campaign_id) and is_withholding and role == "fee" and delivery_kind is None
                and details_label in _SHARED_FEE_CATEGORIES and srid_col is not None
                and row.get(sku_col) in (None, "") and row.get(srid_col) in (None, ""))
            no_promo_markers = (
                role == "продажа" and norm(row.get(cols[wb._TYPE])) == role
                and len(campaign_cols) == 1 and absent_id(campaign_raw)
                and promo_code is not None and absent_id(row.get(promo_code))
                and all(col is not None and explicit_zero(row.get(col)) for col in promo_discounts))
            yield _Line(doc, number, kind, f"{first}/{last}", role,
                        _id(row.get(sku_col), r"[1-9][0-9]{0,19}"),
                        _srid(row.get(srid_col)),
                        _id(row.get(operation_col), r"[1-9][0-9]{0,19}"),
                        sku_basis_wb._positive_quantity(row.get(quantity_col)),
                        _sold_on(sheet, row.get(sold_col)) if role == "продажа" else None,
                        (-money(row[cols[wb._GOODS]]) if role == "возврат" else
                         money(row[cols[wb._GOODS]]) if role == "продажа" and (campaign_id or no_promo_markers) else None),
                        campaign_id, campaign_unclear, delivery_kind, delivery_amount,
                        other_amount, other_candidate, no_promo_markers, campaign_only_fee,
                        reason_cells(header, row, f"Детализация WB № {doc}, строки {number}")
                        if role == "возврат" and norm(row.get(cols[wb._TYPE])) == "возврат" else None,
                        exact_day(_sold_on(sheet, row.get(returned_col))) if role == "возврат" else None,
                        exact_day(_sold_on(sheet, row.get(booked_col))) if delivery_kind else None,
                        _id(row.get(reversal_col), r"[1-9][0-9]{0,19}") if delivery_kind == "reverse-credit" else None)


def _key(store, domain, *parts):
    material = json.dumps(["wb", str(store), domain, *parts], separators=(",", ":"))
    return "wb_" + sha256(material.encode()).hexdigest()


def _decision_evidence(store, accepted):
    # Chronological report order keeps the confirmed prefix intact when later
    # weeks arrive. Only the bound operation determines the event identity.
    return {"events": [
        dict(key=_key(store, "decision-event", line.operation), kind=kind, sku=line.sku,
             amount=explain_wb._rub(amount) + " ₽", ref=line.ref)
        for line, kind, amount in sorted(accepted, key=lambda event: (
            event[0].span, event[0].doc, event[0].number))
        if amount  # Zero has neither sign; it still participates in existing controls.
    ]}


def _fee_controls(books, details, *, delivery_corrections=None):
    groups = {"logistics": "стоимость доставки", "withholdings": "прочие удержания/выплаты"}
    expected = {group: {} for group in groups}
    for sheets in books.values():
        for sheet in sheets:
            lines = wb_weekly.statement_lines(sheet)
            if not lines:
                continue
            head, _ = wb._header(sheet, wb_weekly._BASE)
            columns = {group: _column(sheet.rows[head][1], label) for group, label in groups.items()}
            for line, (_, row) in zip(lines, sku_basis_wb._body(sheet, head), strict=True):
                for group, column in columns.items():
                    try:
                        expected[group][line["statement"]] = money(row.get(column))
                    except ReportError:
                        continue  # An optional control is not evidence of zero.
    checked = {group: set() for group in groups}
    for doc, (report, _, _, _, _) in details.items():
        for group, n, known, net in report.operations:
            if group not in groups or doc not in expected[group]:
                continue
            corrections = delivery_corrections.get(doc, ()) if delivery_corrections and group == "logistics" else ()
            known += len(corrections)
            net -= sum(corrections, ZERO)
            amount = expected[group][doc]
            if (n == known and amount == -net and (group != "logistics" or amount >= ZERO)
                    and group not in report.missing_charge_columns):
                checked[group].add(doc)
    return checked


def _campaign_delivery(lines, operations, sales, campaign_sales, merchandise_returns, checked, accepted):
    costs = defaultdict(lambda: defaultdict(lambda: ZERO))
    refs = defaultdict(lambda: defaultdict(list))
    seen = set()
    unresolved = set()
    blocked = set()
    for line in lines:
        if line.delivery_kind is None:
            continue
        sale = campaign_sales.get(line.identity)
        if (sale and line.doc in checked and line.operation and operations[line.operation] == 1
                and line.delivery_amount is not None and line.delivery_amount >= ZERO
                and not line.campaign_unclear and line.campaign_id in (None, sale.campaign_id)
                and (line.delivery_kind == "forward" or (line.delivery_kind == "reverse"
                     and line.identity in merchandise_returns and line.span[-10:] >= sale.sold_on))):
            costs[sale.campaign_id][line.delivery_kind] += line.delivery_amount
            refs[sale.campaign_id][line.delivery_kind].append(line.ref)
            accepted[sale.campaign_id].append((line, line.delivery_kind, -line.delivery_amount))
            seen.add((line.identity, line.delivery_kind))
        else:
            unresolved.add((line.sku, line.srid))
            if line.campaign_id:
                blocked.add(line.campaign_id)
            # A row with the same Srid but an unexplained SKU must not
            # disappear just because another row for the sale did match.
            if line.srid and line.identity not in sales:
                unresolved.add((None, line.srid))
    for identity, sale in campaign_sales.items():
        if ((identity, "forward") not in seen or
                (identity in merchandise_returns and (identity, "reverse") not in seen) or
                any((sku, srid) in unresolved for sku in (None, sale.sku) for srid in (None, sale.srid))):
            blocked.add(sale.campaign_id)
    return costs, refs, blocked


def _other_campaign_fees(lines, operations, campaign_sales, checked, accepted):
    amounts = defaultdict(lambda: [ZERO, ZERO])
    refs = defaultdict(list)
    blocked = set()
    for line in lines:
        if not line.other_candidate or line.campaign_only_fee:
            continue
        sale = campaign_sales.get(line.identity)
        if (sale and line.campaign_id == sale.campaign_id and line.doc in checked and line.operation
                and operations[line.operation] == 1 and line.other_amount is not None
                and line.span[-10:] >= sale.sold_on):
            if line.other_amount > ZERO:
                amounts[sale.campaign_id][0] += line.other_amount
                accepted[sale.campaign_id].append((line, "withholding", -line.other_amount))
            elif line.other_amount < ZERO:
                amounts[sale.campaign_id][1] -= line.other_amount
                accepted[sale.campaign_id].append((line, "compensation", -line.other_amount))
            if line.other_amount:
                refs[sale.campaign_id].append(line.ref)
        elif line.other_amount != ZERO:
            # No allocation by report, SKU alone or date. Only withhold the
            # adjusted figure for campaigns explicitly implicated by the row.
            if sale:
                blocked.add(sale.campaign_id)
            if line.campaign_id:
                blocked.add(line.campaign_id)
    return amounts, refs, blocked


def _shared_campaign_fees(lines, store, summaries, details, checked, assigned_fees):
    operations = Counter(line.operation for line in lines if line.operation)
    unallocated_by_document = {}
    documents_with_sku_risk = set()
    rows, unresolved = [], []
    for line in lines:
        if not line.other_candidate or line.other_amount == ZERO or line.ref in assigned_fees:
            continue
        unallocated_by_document.setdefault(line.doc, dict(period=line.span, ref=line.ref))
        if not line.campaign_only_fee:
            documents_with_sku_risk.add(line.doc)
            reason = ("Не указан подтверждённый ID акции." if not line.campaign_id else
                      "Не подтверждены категория удержания или отсутствие связи с SKU и Srid.")
        elif line.doc not in checked:
            reason = "Не сверены прочие удержания и выплаты по документу."
        elif not line.operation or operations[line.operation] != 1:
            reason = "Не подтверждён уникальный RRD ID удержания или выплаты."
        elif line.other_amount is None:
            reason = "Не подтверждена отдельная сумма удержания или выплаты."
        else:
            amount = -line.other_amount
            rows.append(dict(key=_key(store, "shared-fee", line.operation), campaign=line.campaign_id,
                             kind="cost" if amount < ZERO else "credit",
                             amount=explain_wb._rub(amount, signed=True) + " ₽", ref=line.ref, period=line.span))
            continue
        unresolved.append(dict(campaign=line.campaign_id, ref=line.ref, period=line.span, reason=reason))
    for doc, item in unallocated_by_document.items():
        if doc not in documents_with_sku_risk:
            item["basketHoldSku"] = False
    documents = [dict(document=doc, period=f"{start}/{end}", verified=doc in checked,
                      ref=f"Детализация WB № {doc}")
                 for doc, (start, end, _, _) in sorted(summaries.items()) if doc in details]
    return dict(documents=documents, rows=rows, unresolved=unresolved), list(unallocated_by_document.values())


def _project(lines, store, coverage_start, coverage_gap, fee_checked, *, linked_returns=None):
    operations = Counter(line.operation for line in lines if line.operation)
    sales, returns = defaultdict(list), defaultdict(list)
    unclear = set()
    for line in lines:
        if line.role == "продажа" and line.identity:
            sales[line.identity].append(line)
        elif line.role == "возврат" and line.identity:
            returns[line.identity].append(line)
        elif line.role != "fee":
            # Missing identifiers may hide another return or competing sale.
            unclear.add((line.kind, line.sku, line.srid))

    @cache
    def cohort_gap(identity):
        kind, sku, srid = identity
        sale, = sales[identity]
        peers = returns[identity]
        if coverage_gap or not coverage_start <= sale.sold_on <= sale.span[-10:]:
            return coverage_gap or _PRIOR
        # Never link across report types. A lookalike return in another type
        # still makes the cumulative interpretation unsafe.
        if (any((kind, s, r) in unclear for s in (None, sku) for r in (None, srid))
                or any(returns.get((other, sku, srid)) for other in ("основной", "по выкупам") if other != kind)
                or any(not p.operation or operations[p.operation] != 1 or not p.units
                       or p.span[-10:] < sale.sold_on for p in peers)):
            return _PRIOR
        # Evaluate the entire cohort, not upload order or a guessed chronology.
        return _EXCESS if sum(p.units for p in peers) > sale.units else None

    campaign_sales = {}
    for identity, candidates in sales.items():
        if len(candidates) != 1:
            continue
        sale, = candidates
        if (sale.campaign_id and sale.operation and operations[sale.operation] == 1
                and sale.sold_on and sale.span[:10] <= sale.sold_on <= sale.span[-10:]):
            campaign_sales[identity] = sale

    @cache
    def campaign_for(identity):
        sale = campaign_sales.get(identity)
        if sale and not any(p.campaign_unclear or (p.campaign_id and p.campaign_id != sale.campaign_id)
                            for p in returns[identity]):
            return sale.campaign_id
        return None

    result = []
    accepted = defaultdict(list)
    campaign_returns = defaultdict(lambda: ZERO)
    campaign_return_units = defaultdict(int)
    merchandise_returns = set()
    unresolved_returns = set()
    blocked_campaigns = set()
    for line in lines:
        if line.role != "возврат":
            continue
        if not line.sku:
            unresolved_returns.add((line.sku, line.srid))
            if line.campaign_id:
                blocked_campaigns.add(line.campaign_id)
            continue
        distinct = bool(line.operation and operations[line.operation] == 1)
        source = [line.operation] if distinct else [line.doc, line.number]
        out = dict(key=_key(store, "return", *source), sku=line.sku, period=line.span, refs=[line.ref])
        # This row's signed amount is controlled independently of the original
        # sale and every other return. A repeated/unknown RRD ID is not a line
        # we can safely count, even when the report total reconciles.
        if distinct:
            out.update(amount=explain_wb._rub(line.amount) + " ₽", amountLabel=_LABEL)
        original = sales.get(line.identity, [])
        sale = original[0] if len(original) == 1 else None
        if sale:
            out["refs"].append(sale.ref)
        if not distinct:
            gap = _OPERATION
        elif not sale or (sale.operation and operations[sale.operation] != 1):
            gap = _MATCH
        elif not sale.sold_on or not sale.units or not line.units:
            gap = _FACTS
        else:
            gap = cohort_gap(line.identity)
            if not gap:
                # The native baseline reuses the same identity, duplicate and
                # cumulative quantity gates as the return card. Keep these raw
                # links local to the preview builder, never in the response.
                if linked_returns is not None:
                    linked_returns[line.ref] = sale
                out.update(saleOn=sale.sold_on, returnedUnits=line.units,
                           saleKey=_key(store, "sale", *sale.identity))
                if campaign := campaign_for(sale.identity):
                    out["wbCampaignId"] = campaign
        if "wbCampaignId" in out and line.amount <= ZERO:
            campaign_returns[out["wbCampaignId"]] -= line.amount
            accepted[out["wbCampaignId"]].append((line, "return", line.amount))
            campaign_return_units[line.identity] += line.units
            merchandise_returns.add(line.identity)
        else:
            unresolved_returns.add((line.sku, line.srid))
            if line.campaign_id:
                blocked_campaigns.add(line.campaign_id)
        if gap:
            out["gap"] = gap
        result.append(out)
    totals = defaultdict(lambda: ZERO)
    units_by_date = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    sales_gaps = set()
    for line in lines:
        if line.role != "продажа" or not line.campaign_id:
            continue
        campaign = line.campaign_id
        if campaign_sales.get(line.identity) is not line or line.amount < ZERO:
            sales_gaps.add(campaign)
            continue
        totals[campaign] += line.amount
        accepted[campaign].append((line, "sale", line.amount))
        # Also validate cohorts without a proved return. Zero describes only
        # the uploaded, contiguous details, not the campaign's whole lifetime.
        if (not line.units or cohort_gap(line.identity)
                or any((sku, srid) in unresolved_returns
                       for sku in (None, line.sku) for srid in (None, line.srid))):
            blocked_campaigns.add(campaign)
        else:
            units = units_by_date[campaign][line.sku, line.sold_on]
            units[0] += line.units
            units[1] += campaign_return_units[line.identity]

    delivery_checked = fee_checked["logistics"]
    delivery_costs, delivery_refs, delivery_blocked = _campaign_delivery(
        lines, operations, sales, campaign_sales, merchandise_returns, delivery_checked, accepted)
    other_amounts, other_refs, other_blocked = _other_campaign_fees(
        lines, operations, campaign_sales, fee_checked["withholdings"], accepted)
    delivery_docs_unconfirmed = any(line.doc not in delivery_checked for line in lines)
    summaries = []
    for campaign in sorted(totals.keys() | sales_gaps | blocked_campaigns):
        if campaign not in totals and campaign not in sales_gaps:
            continue  # An unmatched return alone is not a verified campaign sale.
        row = dict(id=campaign, sales=explain_wb._rub(totals[campaign]) + " ₽" if campaign in totals else None,
                   linkedWithholdings=explain_wb._rub(campaign_returns[campaign]) + " ₽"
                   if campaign in campaign_returns or (campaign not in blocked_campaigns and campaign not in sales_gaps)
                   else None)
        if campaign in sales_gaps:
            row["gap"] = "Не все строки продаж акции подтверждены; показаны только сверенные суммы."
        elif campaign in blocked_campaigns:
            row["gap"] = "Есть несверенные отчёты или возвраты, которые нельзя однозначно отнести к продажам акции."
        balance = None
        if "gap" not in row:
            balance = totals[campaign] - campaign_returns[campaign]
            row["balanceBeforeExpenses"] = explain_wb._rub(balance) + " ₽"
        by_direction = delivery_costs[campaign]
        trustworthy = balance is not None and not delivery_docs_unconfirmed and campaign not in delivery_blocked
        delivery = {direction: explain_wb._rub(by_direction.get(direction, ZERO)) + " ₽"
                    if trustworthy or direction in by_direction else None for direction in ("forward", "reverse")}
        delivery["refs"] = dict(delivery_refs[campaign])
        if trustworthy:
            delivery["balance"] = explain_wb._rub(balance - by_direction.get("forward", ZERO)
                                                  - by_direction.get("reverse", ZERO)) + " ₽"
            row["costBasis"] = [dict(sku=sku, saleOn=day, soldUnits=sold, returnedUnits=returned)
                                for (sku, day), (sold, returned) in sorted(units_by_date[campaign].items())]
            row["decisionEvidence"] = _decision_evidence(store, accepted[campaign])
        else:
            delivery["gap"] = ("Не подтверждён остаток до расходов или контроль доставки по всем детализациям."
                               if balance is None or delivery_docs_unconfirmed else
                               "Не все строки доставки связаны по Srid и SKU или подтверждены направление и сумма.")
        row["logistics"] = delivery
        if campaign in other_refs or campaign in other_blocked:
            charges, credits = other_amounts[campaign]
            row["otherFees"] = dict(withholdings=explain_wb._rub(charges) + " ₽" if charges else None,
                                    compensations=explain_wb._rub(credits) + " ₽" if credits else None,
                                    refs=other_refs[campaign])
            if campaign in other_blocked:
                row["otherFees"]["gap"] = "Есть строки, для которых не подтверждены связь с акцией, отдельная сумма или контроль отчёта."
        summaries.append(row)
    return result, [dict(id=sale.campaign_id, sku=sale.sku, saleOn=sale.sold_on,
                         ref=sale.ref, key=_key(store, "sale", *sale.identity))
                    for sale in campaign_sales.values()], summaries


def build(books, store):
    """Project already parsed, independently store-bound books (byte keys deduplicate replays)."""
    if not store:
        return dict(rows=[], note="Нужен подтверждённый магазин WB.")
    try:
        summaries, details = sku_basis_wb._read_documents(books, store)
        if not summaries or not details:
            return dict(rows=[], note="Нужны недельная сводка и сверенные детализации WB: сводка не связывает возвраты с продажами.")
        # Verify each relationship before using any row. Then check history
        # coverage separately; missing history can still leave source-only evidence.
        for doc, detail in sorted(details.items()):
            exact = {doc: summaries[doc]} if doc in summaries else {}
            sku_basis_wb._scope(exact, {doc: detail})
        try:
            scope = sku_basis_wb._scope(summaries, details)
            first = scope.split("/")[0]
            coverage_gap = None
        except ReportError as exc:
            scope, first, coverage_gap = None, "", str(exc)
        lines, fee_checked = list(_lines(summaries, details)), _fee_controls(books, details)
        linked_returns = {}
        rows, campaign_sales, campaign_summary = _project(lines, store, first, coverage_gap, fee_checked,
                                                          linked_returns=linked_returns)
        assigned_fees = {ref for campaign in campaign_summary for ref in campaign.get("otherFees", {}).get("refs", [])}
        shared, unallocated = _shared_campaign_fees(
            lines, store, summaries, details, fee_checked["withholdings"], assigned_fees)
        from .wb_regular_period import build_regular_periods
        # A proved campaign-wide operation is not an unidentified expense of a regular sale.
        regular = (build_regular_periods(books, lines, details, fee_checked, linked_returns, through=scope[-10:],
                                         store=store, verified_campaign_fee_refs={row["ref"] for row in shared["rows"]})
                   if scope and campaign_sales else [])
        regular_docs = ([
            dict(document=doc, start=start, end=end,
                 status="missing-detail" if doc not in details else
                 "verified" if doc in fee_checked["logistics"] else "unverified")
            for doc, (start, end, _, _) in sorted(summaries.items())
        ] if campaign_sales else [])
    except ReportError as exc:
        return dict(rows=[], note=str(exc))
    campaign_evidence = dict(period=scope, rows=campaign_summary)
    if fee_checked["withholdings"] or unallocated:
        campaign_evidence["shared"] = shared
    if unallocated:
        campaign_evidence["unallocatedFees"] = unallocated
    return dict(rows=rows, note=_NOTE, **({"wbCampaignSales": campaign_sales} if campaign_sales else {}),
                **({"wbRegularPeriods": regular} if regular else {}),
                **({"wbRegularDocuments": regular_docs} if regular_docs else {}),
                **({"wbCampaignSummary": campaign_evidence} if campaign_summary or unallocated else {}))

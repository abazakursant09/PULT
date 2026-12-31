"""Join checked service rows to independent buyer-payment/order evidence."""
from collections import Counter, defaultdict

from . import explain_ym as explanation, sku_basis_ym as payments, yandex as ym
from .model import identifier, norm, single_header
from .ym_evidence import _CATEGORY
from .sku_logistics import Fee, project
from .return_trend import ReturnEvent, ReturnExpense, emit
from .return_reasons import exact_day, reason_cells, source_column
from .xlsx import ReportError


_KINDS = {"доставка": "forward", "доставка покупателю": "forward", "обратная логистика": "reverse"}


def _id(value):
    try:
        return identifier(value)
    except ReportError:
        return None


def build(books, store, basis, *, trend=None):
    month = basis["period"]
    action = (f"Сверьте XLSX Яндекс Маркета «По стоимости услуг» {('за ' + month) if month else 'за закрытый месяц'}, "
              "«По заказам» и «О платежах»: нужны номер заказа, явный SKU и подтверждённая операция; "
              "расход на заказ без SKU не распределяем.")
    if not month or not basis["rows"]:
        emit(trend, month, "", complete=False)
        return project(basis, {}, [], set(), basis.get("note") or action)
    services, orders, ledgers = [], [], []
    positions = defaultdict(list)
    goods_returns = defaultdict(list)
    try:
        for sheets in books.values():
            report = ym.parse_workbook(sheets)
            if report.external_store_id != store:
                emit(trend, month, "", complete=False)
                return project(basis, {}, [], {None}, action)
            if report.format == "ym_services" and report.scope == month and report.reported_total == report.total:
                services.append(sheets)
            elif report.format == "ym_orders":
                orders.append(report)
                for tab, sheet in enumerate(sheets, 1):
                    hit = single_header(sheet, (ym._STORE, ym._ORDER, ym._SKU, ym._PRICE, ym._UNITS))
                    if hit is None:
                        continue
                    head, cols = hit
                    header = sheet.rows[head][1]
                    goods_col = source_column(header, "ID возврата товара")
                    tx_col = source_column(header, "ID транзакции возврата платежа")
                    return_col = source_column(header, "Дата возврата товара")
                    for n, row in sheet.rows[head+1:]:
                        if all(v in ym._BLANK for v in row.values()):
                            continue
                        key = (identifier(row.get(cols[ym._ORDER])), identifier(row.get(cols[ym._SKU])))
                        period = report.periods[0] if len(report.periods) == 1 else "выбранный комплект"
                        ref = f"ЯМ «По заказам» {period}, лист {tab}, строка {n}"
                        positions[key].append(ref)
                        goods_id, tx = _id(row.get(goods_col)), _id(row.get(tx_col))
                        if goods_id and tx:
                            goods_returns[key].append((goods_id, tx, reason_cells(
                                header, row, ref, label="Причина возврата товара", code="Код причины возврата товара"),
                                exact_day(ym._day(ym._source_date(sheet, row.get(return_col)), with_time=True))))
            elif report.format == "ym_netting" and report.scope and report.scope <= month:
                ledgers.append((report, sheets))
        if len(services) != 1 or not orders:
            emit(trend, month, "", complete=False)
            return project(basis, {}, [], {None}, action)
        order_proof = explanation._buyer_refs(orders)
        paid, returned, seen = defaultdict(list), defaultdict(list), set()
        events, blocked, risk = defaultdict(set), set(), set()
        for report, sheets in ledgers:
            payment_proof = explanation._buyer_refs([report])
            for tx, valid, day, key, src, subtype, value, tab, line in payments._transactions(sheets):
                if tx in seen:
                    emit(trend, month, "", complete=False)
                    return project(basis, {}, [], {None}, action)
                seen.add(tx)
                if not value:
                    continue
                kind = ("forward" if src == payments._BUYER and subtype == "начисление" else
                        "reverse" if src == payments._RETURN and subtype in {"возврат", "удержание"} else None)
                if kind is None:
                    continue
                if not valid or None in key or (kind == "forward" and not (
                        payment_proof.get(key) == order_proof.get(key) == [value])):
                    if report.scope == month:
                        blocked.add(key[1])
                        if kind == "reverse":
                            risk.add(key[1])
                    continue
                ref = f"ЯМ «О платежах» {report.scope}, лист {tab}, строка {line}"
                (paid if kind == "forward" else returned)[key[:2]].append((key, report.scope, day, abs(value), ref, tx))
                if report.scope == month:
                    events[key[1]].add((key[:2], kind))
        fees, unmatched, entries = [], 0, []
        coverage = ym._Coverage()
        for tab, sheet in enumerate(services[0], 1):
            signed = {}
            if ym._service_part(sheet, coverage, signed_lines=signed) is None:
                if ym._service_control(sheet, coverage) is None and ym._metadata_sheet(sheet):
                    coverage.sections.append([ym._metadata_line(row) for _, row in sheet.rows])
                continue
            hit = single_header(sheet, (ym._STORE, ym._ACT))
            head = sheet.rows[hit[0]][1]
            order_col = ym._column(head, "Номер заказа")
            sku_col = ym._column(head, ym._SKU)
            service_day = ym._column(head, ym._SERVICE_DAY, ym._SERVICE_TIME)
            billed_day = ym._column(head, "Дата начисления услуги")
            rows = dict(sheet.rows)
            for name, items in signed.items():
                if (_CATEGORY.get(name) != "ym_service_logistics" and "логистик" not in name and "доставк" not in name):
                    continue
                for n, value in items:
                    if not value:
                        continue
                    row = rows[n]
                    identity = (_id(row.get(order_col)), _id(row.get(sku_col)))
                    dates = tuple(exact_day(ym._day(ym._source_date(sheet, row.get(c)), with_time=True))
                                  if c is not None else None for c in (service_day, billed_day))
                    entries.append((identity, _KINDS.get(name), tab, n, value, tuple(sorted(row.items())), dates))
        bases = {kind for section in coverage.sections for line in section
                 for kind in ym._BASES["ym_services"] if kind in line}
        signatures = Counter(sig for _, _, _, _, _, sig, _ in entries)
        goods_ids = Counter(item[0] for records in goods_returns.values() for item in records)
        facts, reverse_expenses = [], []
        def proof(identity):
            sales, refunds = paid[identity], returned[identity]
            if (len(sales) == len(refunds) == len(positions[identity]) == 1
                    and refunds[0][0] == sales[0][0] and refunds[0][2] >= sales[0][2]
                    and refunds[0][3] <= sales[0][3]):
                row = refunds[0]
                parts = goods_returns[identity]
                cause, when = None, None
                if len(parts) == 1 and parts[0][1] == row[5] and goods_ids[parts[0][0]] == 1:
                    cause, when = parts[0][2:]
                    if when and when < sales[0][2]:
                        when = None
                return ReturnEvent(identity[1], identity, identity, row[1], row[3], row[4], cause, when)
            return None
        for identity, rows in list(returned.items()):
            if not any(r[1] == month for r in rows):
                continue
            fact = proof(identity)
            if fact:
                facts.append(fact)
            else:
                risk.add(identity[1])
        for identity, kind, tab, n, value, signature, dates in entries:
            order, sku = identity
            sales = paid[identity]
            returns = returned[identity]
            eligible = sales if kind == "forward" else returns
            if kind != "forward":
                fact = proof(identity) if kind == "reverse" and signatures[signature] == 1 else None
                if fact:
                    charge_day = dates[0] if bases == {"по дате оказания услуги"} else dates[1] if bases == {"по дате начисления услуги"} else None
                    reverse_expenses.append(ReturnExpense(fact, month, value,
                                                          f"ЯМ «По стоимости услуг» {month}, лист {tab}, строка {n}", charge_day))
                else:
                    risk.add(sku if order and sales else None)
            if (not order or not sku or not kind or len(sales) != 1 or len(eligible) != 1 or len(positions[identity]) != 1
                    or eligible[0][1] != month or eligible[0][2] < sales[0][2]
                    or eligible[0][0] != sales[0][0] or sum(r[3] for r in returns) > sales[0][3]
                    or signatures[signature] != 1):
                blocked.add(sku if order and sales else None)
                unmatched += 1
                continue
            refs = (f"ЯМ «По стоимости услуг» {month}, лист {tab}, строка {n}", sales[0][4],
                    eligible[0][4], positions[identity][0])
            fees.append(Fee(sku, identity, kind, value, refs))
    except ReportError:
        emit(trend, month, "", complete=False)
        return project(basis, {}, [], {None}, action)
    emit(trend, month, next(iter(bases)) if len(bases) == 1 else "", facts, reverse_expenses, risk)
    return project(basis, events, fees, blocked, action, unmatched=unmatched)


def return_windows(books, store):
    observed = set()
    for sheets in books.values():
        report = ym.parse_workbook(sheets)
        if report.format in {"ym_netting", "ym_services"} and report.scope:
            observed.add(report.scope)
    windows = []
    for month in sorted(observed)[-2:]:
        basis = payments.build(books, store, selected_period=month)
        build(books, store, {**basis, "period": month}, trend=windows)
    return windows

"""Use the posting namespace and verified realization, not a SKU allocation estimate."""
from collections import Counter, defaultdict

from . import explain_ozon as realization, ozon, ozon_sku_charges as charges
from .logistics_growth_ozon import _HEADER, _STORNO, _accrual
from .model import headers, money, norm, single_header
from .sku_charges import key
from .sku_logistics import Fee, project
from .sku_basis_ozon import build as realization_basis
from .return_trend import ReturnEvent, ReturnExpense, emit
from .return_reasons import exact_day, reason_cells, source_column
from .xlsx import ReportError


_DIRECT = {"доставка покупателю", "доставка до покупателя"}
_REVERSE = {"обратная доставка", "обратная логистика"}


def _positions(books, store, shop_id):
    periods = defaultdict(dict)
    for sheets in books.values():
        for tab, sheet in enumerate(sheets, 1):
            ops = []
            report = ozon.reconcile(sheet, operations=ops)
            if not report or (shop_id(sheet) not in (None, store)):
                continue
            month = report.scope
            docs = [ref for ns, ref, total in report.evidence if ns == ozon.DOCUMENT_BASIS and total == report.total]
            if len(docs) != 1 or report.reported_total != report.total or report.format in periods[month]:
                periods[month]["conflict"] = True
                continue
            periods[month][report.format] = (docs[0], realization._items(sheet, report), sheet, ops, tab)
    for month, forms in sorted(periods.items()):
        m, o = forms.get(realization._MONTHLY), forms.get(realization._ORDER)
        if not m or not o or forms.get("conflict") or m[:2] != o[:2]:
            continue
        yield month, o[2], o[3], o[4]


def _posting_column(sheet):
    for i, (_, top) in enumerate(sheet.rows[:-1]):
        if not headers(top, (ozon._SKU, "Артикул", "Название товара")):
            continue
        lower = sheet.rows[i + 1][1]
        if headers(lower, (ozon._SALES, ozon._RETURNS)):
            cols = [c for c, v in top.items() if norm(v) == "отправление"
                    and norm(lower.get(c)) in {"номер", "номер отправления", "номер отправления озон"}]
            return cols[0] if len(cols) == 1 else None
    return None


def _return_headers(sheet):
    for i, (_, top) in enumerate(sheet.rows[:-1]):
        leaf = sheet.rows[i + 1][1]
        if headers(top, (ozon._SKU, "Артикул", "Название товара")) and headers(leaf, (ozon._SALES, ozon._RETURNS)):
            group = ""
            result = {}
            for c in sorted(top.keys() | leaf.keys()):
                group = norm(top.get(c)) or group
                if group == "возвращено клиентом":
                    result[c] = leaf.get(c)
            return result
    return {}


def _shipping_date_column(sheet, posting_column):
    if posting_column is None:
        return None
    for i, (_, top) in enumerate(sheet.rows[:-1]):
        if norm(top.get(posting_column)) != "отправление":
            continue
        leaf = sheet.rows[i + 1][1]
        c = posting_column+1
        if not norm(top.get(c)) and norm(leaf.get(c)) in {"дата", "дата отправления"}:
            return c
    return None


def _optional_day(value):
    try:
        return exact_day(ozon._booking_day(value))
    except ReportError:
        return None


def build(books, store, basis, shop_id, *, trend=None):
    period = basis["period"]
    action = (f"Сверьте XLSX Ozon «По начислениям» и обе формы реализации {('за ' + period) if period else 'за закрытый месяц'}: "
              "нужны совпавший итог, явные SKU, номер отправления и вид доставки; для позднего возврата — исходная продажа.")
    if not period or not basis["rows"]:
        emit(trend, period, "месяц реализации Ozon", complete=False)
        return project(basis, {}, [], set(), action)
    blocked, events, unbound_returns = set(), defaultdict(set), set()
    sales, refunds = defaultdict(list), defaultdict(list)
    candidates = []
    current_proved = False
    try:
        for month, sheet, ops, tab in _positions(books, store, shop_id):
            current_proved |= month == period
            posting = _posting_column(sheet)
            shipping_day = _shipping_date_column(sheet, posting)
            return_headers = _return_headers(sheet)
            returned_col = source_column(return_headers, "Дата возврата")
            for n, sku, sold, returned, row in ops:
                identity = (key(row.get(posting)), sku)
                ref = f"Позаказная реализация Ozon {month}, лист {tab}, строка {n}"
                for amount, kind, bucket in ((sold, "forward", sales), (returned, "reverse", refunds)):
                    if amount <= 0 or month > period:
                        continue
                    if identity[0] is None:
                        if month == period:
                            blocked.add(sku)
                            if kind == "reverse":
                                unbound_returns.add(sku)
                        continue
                    bucket[identity].append((month, ref, amount, reason_cells(return_headers, row, ref)
                                             if kind == "reverse" else None,
                                             _optional_day(row.get(returned_col if kind == "reverse" else shipping_day))))
                    if month == period:
                        events[sku].add((identity, kind))
        for sheets in books.values():
            for tab, sheet in enumerate(sheets, 1):
                hit = single_header(sheet, _HEADER)
                if not hit or shop_id(sheet) != store:
                    continue
                head, cols = hit
                # Direct interest only in the printed target month, including malformed target tables.
                active = any(bounds and bounds[0].isoformat()[:7] <= period <= bounds[1].isoformat()[:7]
                             for row in sheet.rows[:head]
                             for _, bounds in (ozon._coverage((row,), monthly=False),))
                if active and _accrual(sheet, period, store, shop_id) is not None:
                    candidates.append((sheet, head, cols, tab))
        if len(candidates) != 1:
            emit(trend, period, "месяц реализации Ozon", complete=False)
            return project(basis, {}, [], {None}, action)
        sheet, head, cols, tab = candidates[0]
        header = sheet.rows[head][1]
        posting = charges._column(header, "номер отправления", "отправление")
        sku_col = charges._column(header, "sku", "sku ozon")
        namespace = charges._column(header, "тип идентификатора начисления", "тип id начисления")
        final = next(c for c, v in header.items() if norm(v) in ozon._FINAL)
        delivery = [(n, row) for n, row in sheet.rows[head + 1:]
                    if norm(row.get(cols[ozon._GROUP])) == "услуги доставки" and money(row[final])]
        signatures = Counter(tuple(sorted(row.items())) for _, row in delivery)
        fees, unmatched = [], 0
        risk, facts, expenses = set(), [], []
        def proof(identity):
            paid, refunded = sales[identity], refunds[identity]
            if (identity[0] and identity[1] and len(paid) == len(refunded) == 1
                    and paid[0][0] <= refunded[0][0] <= period and refunded[0][2] <= paid[0][2]):
                row = refunded[0]
                prior = paid[0][4]
                if prior and row[4] and row[4] < prior:
                    return ReturnEvent(identity[1], identity, identity, row[0], row[2], row[1])
                return ReturnEvent(identity[1], identity, identity, row[0], row[2], row[1], row[3], row[4])
            return None
        for identity, rows in list(refunds.items()):
            if not any(r[0] == period for r in rows):
                continue
            fact = proof(identity)
            if fact:
                facts.append(fact)
            else:
                risk.add(identity[1])
        risk.update(unbound_returns)
        for n, row in delivery:
            label = norm(row.get(cols[ozon._KIND]))
            name = _STORNO.get(label, label)
            kind = "forward" if name in _DIRECT else "reverse" if name in _REVERSE else None
            ident, _ = charges._posting_key(row, posting, namespace, cols[ozon._ID])
            sku = key(row.get(sku_col))
            identity = (ident, sku)
            sold, returned = sales[identity], refunds[identity]
            eligible = sold if kind == "forward" else returned
            unique = signatures[tuple(sorted(row.items()))] == 1
            if kind != "forward":
                fact = proof(identity) if kind == "reverse" and unique else None
                if fact:
                    expenses.append(ReturnExpense(fact, period, -money(row[final]),
                                                  f"Ozon «По начислениям» {period}, лист {tab}, строка {n}",
                                                  exact_day(ozon._booking_day(row.get(cols[ozon._BOOKED])))))
                else:
                    risk.add(sku if ident and sold else None)
            if (not kind or not ident or not sku or len(sold) != 1 or len(eligible) != 1
                    or eligible[0][0] != period or sold[0][0] > period
                    or (kind == "reverse" and sum(r[2] for r in returned) > sold[0][2])
                    or not unique):
                blocked.add(sku if ident and sold else None)
                unmatched += 1
                continue
            refs = (f"Ozon «По начислениям» {period}, лист {tab}, строка {n}", sold[0][1], eligible[0][1])
            fees.append(Fee(sku, identity, kind, -money(row[final]), refs))
    except ReportError:
        emit(trend, period, "месяц реализации Ozon", complete=False)
        return project(basis, {}, [], {None}, action)
    emit(trend, period, "месяц реализации Ozon", facts, expenses, risk, complete=current_proved)
    return project(basis, events, fees, blocked, action, unmatched=unmatched)


def return_windows(books, store, shop_id, active):
    months = {active} if active else set()
    try:
        months.update(month for month, *_ in _positions(books, store, shop_id))
    except ReportError:
        pass
    windows = []
    for month in sorted(months)[-2:]:
        basis = realization_basis(books, store, selected_period=month)
        build(books, store, {**basis, "period": month}, shop_id, trend=windows)
    return windows


def build_with_history(books, store, basis, shop_id, active):
    current = build(books, store, basis, shop_id)
    if not active or any("after" in row for row in current["rows"]):
        return current
    try:
        months = [month for month, *_ in _positions(books, store, shop_id) if month < active]
    except ReportError:
        return current
    for month in reversed(months):
        history = build(books, store, realization_basis(books, store, selected_period=month), shop_id)
        history["rows"] = [row for row in history["rows"] if "after" in row]
        if history["rows"]:
            history["note"] = "Другой месяц. Это не результат спорного периода. " + history["note"]
            return {**current, "historical": history}
    return current

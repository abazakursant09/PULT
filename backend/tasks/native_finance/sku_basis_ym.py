"""Post-binding YM SKU preview, verified against synthetic forms only.

The monetary basis is monthly buyer-payment activity, not gross order turnover,
the settlement balance, or profit. Current forms do not establish a complete,
non-overlapping SKU expense ledger, so platformResult is deliberately absent.
"""
from collections import defaultdict

from . import explain_ym as ex
from . import yandex as ym
from .model import identifier, money, norm, single_header
from .note_ym import _order_items
from .xlsx import ReportError


_LABEL = "Платежи покупателей за вычетом связанных возвратов (по дате транзакции)"
_EXPENSES = ("Итог площадки не рассчитан: формы не подтверждают полный состав расходов по SKU "
             "и не исключают повторный учёт удержаний и услуг.")
_UNITS = ("Нет подтверждённых проданных единиц без возвратов: «Передано в доставку» "
          "не подтверждает продажу, а денежный возврат не подтверждает количество.")
_LINKS = "Часть SKU не показана: не подтверждены реквизиты, суммы платежей или возвраты."
_BUYER = norm(ym._BUYER)
_RETURN = "возврат платежа покупателя"


def _empty(note, period=None):
    return {"period": period, "rows": [], "note": note}


def _transactions(sheets):
    """Read locators and exact keys only after the YM adapter validates the book."""
    required = (ym._ID, ym._STORE, ym._AMOUNT, ym._TYPE, ym._DATE)
    for tab, sheet in enumerate(sheets, 1):
        hit = single_header(sheet, required)
        if hit is None:
            continue
        start, cols = hit
        header = sheet.rows[start][1]
        source = ym._column(header, ym._SOURCE)
        fields = [ym._column(header, name) for name in (ym._SHIP, ym._SKU, ym._BANK, ym._BANK_DATE)]
        seen = set()
        for line, row in sheet.rows[start + 1:]:
            if all(v in ym._BLANK for v in row.values()) or ym._subtotal(row, cols[ym._AMOUNT]) is not None:
                continue
            raw_id = row[cols[ym._ID]]
            tx = identifier(raw_id)
            if tx in seen:
                continue
            seen.add(tx)
            day = ym._day(ym._source_date(sheet, row.get(cols[ym._DATE])), with_time=True)
            key = ym._payment_key(sheet, *(row.get(col) for col in fields))
            yield (tx, ym._single_event_id(raw_id), day, key, norm(row.get(source)),
                   norm(row.get(cols[ym._TYPE])), money(row[cols[ym._AMOUNT]]), tab, line)


def build(books, store, *, selected_period=None):
    """Project the newest controlled payment month; older books can prove refunds.

    All evidence is scoped to the independently bound shop before joining the
    existing (order, SKU, bank instruction, bank date) keys. Orders corroborate
    amounts but never contribute a second monetary entry.
    """
    payments, orders, items, blocked = {}, [], set(), set()
    try:
        for sheets in books.values():
            report = ym.parse_workbook(sheets)
            if report.external_store_id != store or not store:
                return _empty("Формы не совпадают с подтверждённым магазином.")
            if report.format == "ym_orders":
                orders.append(report)
                positions = _order_items(sheets)
                blocked.update(sku for _, sku in items & positions)
                items.update(positions)
            elif report.format == "ym_netting":
                if selected_period and report.scope and report.scope > selected_period:
                    continue
                if not report.scope or report.scope in payments or report.reported_total != report.total:
                    return _empty("Нужна одна полная сверенная форма «О платежах» на каждый месяц.")
                payments[report.scope] = (report, sheets)
    except ReportError:
        return _empty("Не удалось сверить структуру или контрольные суммы форм Маркета.")
    if not payments:
        return _empty("Нет сверенной формы «О платежах» за полный месяц.")
    period = selected_period or max(payments)
    if period not in payments:
        return _empty("Нет сверенной формы «О платежах» за выбранный месяц.", period)
    if not orders:
        return _empty("Нужна форма «По заказам» для независимой сверки платежей.", period)

    order_refs = ex._buyer_refs(orders)
    credits, refunds = defaultdict(list), defaultdict(list)
    seen = set()
    for month, (report, sheets) in sorted(payments.items()):
        payment_refs = ex._buyer_refs([report])
        for tx, valid_id, day, key, source, kind, amount, tab, line in _transactions(sheets):
            if tx in seen:
                return _empty("Одна транзакция заявлена в разных месяцах.", period)
            seen.add(tx)
            if not amount:
                continue
            loc = f"«О платежах» {month}, лист {tab}, строка {line}"
            if source == _BUYER and kind == "начисление" and None not in key and valid_id:
                credits[key].append((month, day, amount, loc,
                                     payment_refs.get(key) == order_refs.get(key) == [amount]))
            elif source == _RETURN and kind in {"возврат", "удержание"} and None not in key and valid_id:
                refunds[key].append((month, day, abs(amount), loc))
            elif source in ym._REFUND_SOURCES - {_RETURN}:
                continue  # Compensation reversals are not buyer-payment reversals.
            elif source not in ym._OTHER_SOURCES or source == _RETURN or kind == "возврат":
                blocked.add(key[1])  # Missing SKU means the effect cannot be isolated.

    amounts, refs = defaultdict(lambda: 0), defaultdict(set)
    sales, reversals = defaultdict(lambda: 0), defaultdict(lambda: 0)
    for key in credits.keys() | refunds.keys():
        sku = key[1]
        paid, returned = credits.get(key, ()), refunds.get(key, ())
        if not any(event[0] == period for event in (*paid, *returned)):
            continue
        if len(paid) != 1 or not paid[0][4] or any(day < paid[0][1] for _, day, _, _ in returned):
            blocked.add(sku)
            continue
        month, _, value, payment_loc, _ = paid[0]
        if sum(event[2] for event in returned) > value:
            blocked.add(sku)
            continue
        amounts[sku] += value if month == period else 0
        if month == period:
            sales[sku] += value
        refs[sku].add(payment_loc)
        for refund_month, _, amount, loc in returned:
            if refund_month == period:
                amounts[sku] -= amount
                reversals[sku] += amount
                refs[sku].add(loc)

    rows = [
        {"sku": sku, "realization": ex._rub(value), "realizationLabel": _LABEL,
         "realizationParts": {"sales": ex._rub(sales[sku]), "returns": ex._rub(reversals[sku])},
         "refs": [*sorted(refs[sku]), "«По заказам»: совпали реквизиты и суммы исходных платежей"],
         "missing": [_EXPENSES, _UNITS], "costBlocked": _UNITS}
        for sku, value in sorted(amounts.items()) if None not in blocked and sku not in blocked
    ]
    note = ("Скидки, компенсации и услуги не входят в этот показатель. " + _EXPENSES)
    if blocked:
        note += " " + _LINKS
    elif not rows:
        note += " Нет подтверждённых платежей или возвратов по SKU."
    return {"period": period, "rows": rows, "note": note}

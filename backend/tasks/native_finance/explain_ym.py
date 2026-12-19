"""Local explanation of two consecutive YM settlement statements. No persistence or I/O."""
import json
from collections import defaultdict
from datetime import date
from decimal import Decimal

from . import yandex as ym
from .model import ZERO, identifier, money, norm, single_header
from .xlsx import MAX_BYTES, ReportError, read_xlsx


_PARTS = ("ym_transaction_accruals", "ym_transaction_refunds", "ym_transaction_withholdings")
_LABELS = ("начисления", "возвраты платежей и компенсаций", "прочие удержания")


def _rub(value):
    return format(value or ZERO, ".2f").replace("-", "−").replace(".", ",") + " ₽"


def _parts(report):
    items = report.statement_lines
    amounts = {p["code"]: Decimal(p["amount"]) for p in items}
    if (len(items) != 3 or set(amounts) != set(_PARTS) or report.reported_total != report.total
            or sum(amounts.values()) != report.total or amounts[_PARTS[0]] < 0
            or any(amounts[k] > 0 for k in _PARTS[1:])):
        raise ReportError("Разбивка операций не подтверждена контрольным сальдо.")
    return tuple(amounts[k] for k in _PARTS)


def _trace(sheets):
    """Supplement the adapter's *validated* netting result with private lookup keys.

    Never reconstruct the settlement balance from these selected buyer rows.
    Only explicit buyer reversals qualify; their sum must cover the refund control
    before the text describes the composition of refunds.
    """
    required = (ym._ID, ym._STORE, ym._AMOUNT, ym._TYPE, ym._DATE)
    for sheet in sheets:
        hit = single_header(sheet, required)
        if hit is None:
            continue
        start, cols = hit
        header = sheet.rows[start][1]
        source = ym._column(header, ym._SOURCE)
        fields = [ym._column(header, n) for n in (ym._SHIP, ym._SKU, ym._BANK, ym._BANK_DATE)]
        seen, refunds = set(), defaultdict(list)
        known_debits = True
        for _, row in sheet.rows[start + 1:]:
            if all(v in ym._BLANK for v in row.values()) or ym._subtotal(row, cols[ym._AMOUNT]) is not None:
                continue
            raw_id = row.get(cols[ym._ID])
            tx = identifier(raw_id)
            if tx in seen:
                continue  # The adapter has already rejected conflicting copies.
            seen.add(tx)
            origin, kind = norm(row.get(source)), norm(row.get(cols[ym._TYPE]))
            if kind == "удержание" and origin not in ym._OTHER_SOURCES and money(row[cols[ym._AMOUNT]]):
                known_debits = False  # Could be another refund on a supposedly fully matched item.
            if origin == "возврат платежа покупателя" and kind in {"возврат", "удержание"} and ym._single_event_id(raw_id):
                key = ym._payment_key(sheet, *(row.get(c) for c in fields))
                amount = abs(money(row[cols[ym._AMOUNT]]))
                if None not in key and amount:
                    refunds[key].append(amount)
        return seen, refunds if known_debits else None
    raise ReportError("Нет проверенной таблицы транзакций.")


def _buyer_refs(reports):
    by_ref = defaultdict(list)
    for report in reports:
        for basis, ref, amount in report.evidence:
            if basis == "ym_buyer_payment_item":
                by_ref[tuple(json.loads(ref))].append(amount)
    return by_ref


def _refund_advice(first, second, before, after, groups, orders):
    """Return the largest corroborated refund and its explanation; None means unproven."""
    earlier = _buyer_refs([first])
    later = _buyer_refs([second])
    corroboration = _buyer_refs(orders)
    for refs in (earlier, later):
        for ref, amounts in refs.items():
            if any(amount != order_amount for amount in amounts for order_amount in corroboration.get(ref, ())):
                raise ReportError("Сумма одного и того же платежа расходится в двух формах.")
    if groups is None:
        return None, ("Есть удержания с неустановленным источником. Сальдо сверено, но полнота распределения "
                "возвратов по платежам не доказана. Сначала уточните назначение удержаний.")
    if after[1] == 0:
        return None, "Возвратов с ненулевой суммой во втором месяце нет. Для проверки изменения используйте вклады операций выше."
    # Do not apportion unidentified returns, rebates, overlapping claims or
    # partial evidence to an order merely because the amounts happen to agree.
    proven = (before[1] == 0 and not any(r.incomplete_payment_links for r in (first, second, *orders))
              and sum(sum(v) for v in groups.values()) == -after[1]
              and all(len(earlier.get(k, ())) == len(corroboration.get(k, ())) == 1
                      and k not in later and earlier[k] == corroboration[k]
                      and sum(values) <= earlier[k][0] for k, values in groups.items()))
    if not proven:
        return None, ("Привязка всех возвратов к платежам первого месяца не доказана. "
                "Сверьте реквизиты платежей и документы возврата; полный или частичный возврат по одной сумме определить нельзя.")
    ranked = sorted(((sum(v), sum(v) == earlier[k][0], tuple(sorted(v))) for k, v in groups.items()), reverse=True)
    amount, full, pieces = ranked[0]
    detail = " + ".join(_rub(v) for v in pieces) if 1 < len(pieces) <= 3 else f"операций: {len(pieces)}"
    nature = "полный возврат" if full else "частичный возврат"
    action = (f"Сначала сверьте с документом {nature} по платежу первого месяца: {_rub(amount)} ({detail}). "
              "Связь проверена по реквизитам заказа, товара и платёжного поручения в двух формах.")
    if len(ranked) > 1:
        rest = sum(row[0] for row in ranked[1:])
        nature = ("частичный возврат" if not ranked[1][1] else "полный возврат") if len(ranked) == 2 else "возвраты"
        action += f" По остальным платежам: {nature} на {_rub(rest)}."
    return amount, action


def explain(books: list[bytes]) -> str:
    """Explain one store, two adjacent verified months; orders and service forms are optional.

    Exact file repeats are harmless. Conflicting statements, unknown settlement
    periods and missing settlement controls are not usable. No raw identifiers
    or seller-provided strings are rendered.
    """
    if (not isinstance(books, list) or not 1 <= len(books) <= 12
            or any(not isinstance(b, bytes) for b in books) or sum(map(len, books)) > 6 * MAX_BYTES):
        raise ReportError("Нужен ограниченный комплект XLSX одного магазина за два месяца.")
    net, services, orders, stores = {}, {}, [], set()
    for raw in dict.fromkeys(books):
        sheets = read_xlsx(raw)
        report = ym.parse_workbook(sheets)
        stores.add(report.external_store_id)
        if report.format == "ym_orders":
            orders.append(report)
        elif report.format in {"ym_netting", "ym_services"}:
            target = net if report.format == "ym_netting" else services
            if not report.scope or report.scope in target:
                raise ReportError("Для каждой месячной формы нужны один проверенный период и одна версия файла.")
            if target is net:
                target[report.scope] = (report, _parts(report), *_trace(sheets))
            else:
                target[report.scope] = report
        else:
            raise ReportError("Неизвестная форма Маркета.")
    if len(stores) != 1 or None in stores or len(net) != 2 or services.keys() - net.keys() or len(orders) > 2:
        raise ReportError("Нужны отчёты одного магазина за два месяца без посторонних форм.")
    months = sorted(net)
    a, b = (date.fromisoformat(m + "-01") for m in months)
    if (b.year - a.year) * 12 + b.month - a.month != 1:
        raise ReportError("Для сравнения нужны два последовательных календарных месяца.")
    (first, before, ids1, previous_groups), (second, after, ids2, groups) = (net[m] for m in months)
    if ids1 & ids2:
        raise ReportError("Одна транзакция заявлена в разных месяцах.")
    text = ["Яндекс Маркет. Изменение сальдо по дате транзакции."]
    for m in months:
        report, parts, _, _ = net[m]
        breakdown = "; ".join(f"{label}: {_rub(v)}" for label, v in zip(_LABELS, parts))
        text.append(f"{m}: {breakdown}. Сальдо: {_rub(report.total)}. Сумма частей совпала с итогом отчёта.")
    delta = second.total - first.total
    change = "; ".join(f"{label}: {_rub(y-x)}" for label, x, y in zip(_LABELS, before, after))
    text.append(f"Изменение сальдо: {_rub(delta)}. Вклад в изменение: {change}.")
    if after[1] and after[0] + after[2] >= 0 > second.total:
        text.append(f"Без возвратов сальдо второго месяца составило бы {_rub(after[0]+after[2])}; возвраты изменили его знак.")
    _, advice = _refund_advice(first, second, before, after, groups if previous_groups is not None else None, orders)
    text.append(advice)
    service_values = []
    for m in months:
        r = services.get(m)
        service_values.append(f"{m}: " + (_rub(r.total) if r and r.reported_total == r.total else "нет подтверждённой суммы"))
    text.append("Стоимость услуг отдельно — " + "; ".join(service_values) + ". Не вычитать повторно из сальдо.")
    text.append("Контроль проверяет сумму операций, а не назначение каждой строки. "
                "Отчёты не доказывают причину возврата товара, прибыль или поступление денег в банк.")
    return "\n".join(text)

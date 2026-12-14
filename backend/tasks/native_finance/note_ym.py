"""Local seller priorities from original workbooks. Only the YM forms are inputs to the note."""
from datetime import date

from . import explain_ym as ex
from . import yandex as ym
from .model import ZERO, identifier, money, norm, single_header
from .xlsx import MAX_BYTES, ReportError, read_xlsx


def _looks_ym(sheets):
    # Select before parsing: an unrelated workbook isn't a failed YM report.
    # Partial distinctive headers are candidates too, so corruption can't disappear
    # just because all the mandatory columns are no longer present.
    for sheet in sheets:
        for _, row in sheet.rows[:40]:
            cells = {norm(v) for v in row.values() if isinstance(v, str)}
            leaves = {v.rsplit("/", 1)[-1].strip() for v in cells}
            if ("id магазинов" in leaves and leaves & {
                    "номер заказа", "ваш sku", "id транзакции", "сумма транзакции",
                    "тип транзакции", "дата формирования акта", "стоимость услуги",
                    "дата оказания услуги", "стоимость платного хранения"}):
                return True
            if ({"передано в доставку", "цена продажи (за шт.)"} <= leaves
                    or {"id транзакции", "сумма транзакции", "источник транзакции"} <= leaves
                    or any(v.startswith("информация об услуге/") for v in cells)):
                return True
    return False


def _service_repeats(sheets, report):
    """Reconcile the projection to the adapter; count only identical detail rows within a tab."""
    count, total = 0, ZERO
    extra_positive, extra_negative = ZERO, ZERO
    copies = 0
    for sheet in sheets:
        hit = single_header(sheet, (ym._STORE, ym._ACT))
        if hit is None:
            continue  # Covers, notes and the separate grand total are not charge lines.
        start, _ = hit
        header = dict(sheet.rows[start][1])
        for col, value in ym._upper(sheet, start).items():
            if norm(value) == norm(ym._COST) and header.get(col) in ym._BLANK:
                header[col] = value
        cost = ym._column(header, ym._COST, ym._STORAGE)
        if cost is None:
            raise ReportError("Не распознана конечная стоимость услуги.")
        seen = set()
        for _, row in sheet.rows[start + 1:]:
            key = tuple(sorted((c, v) for c, v in row.items() if v not in ym._BLANK))
            if not key or ym._subtotal(row, cost) is not None:
                continue
            amount = money(row.get(cost))
            total += amount
            count += 1
            if key in seen:
                copies += 1
                if amount >= 0:
                    extra_positive += amount
                else:
                    extra_negative += amount
            seen.add(key)
    if (count, total) != (report.rows, report.total):
        raise ReportError("Строки услуг не согласуются с итогом детализации.")
    return copies, extra_positive, extra_negative


def _order_items(sheets):
    required = (ym._STORE, ym._ORDER, ym._SKU, ym._PRICE, ym._UNITS)
    for sheet in sheets:
        hit = single_header(sheet, required)
        if hit is not None:
            start, cols = hit
            return {(identifier(row.get(cols[ym._ORDER])), identifier(row.get(cols[ym._SKU])))
                    for _, row in sheet.rows[start + 1:] if any(v not in ym._BLANK for v in row.values())}
    raise ReportError("Не найдена детализация заказов.")


_PAY = "ym_netting"
_ORD = "ym_orders"
_SVC = "ym_services"
_LINK = f"{_PAY}+{_ORD}"
_BOTH = f"{_PAY}+{_SVC}"
_SOURCE_LABELS = {_PAY: "«О платежах»", _SVC: "«По стоимости услуг»", _LINK: "«О платежах» и «По заказам»",
                  _BOTH: "«О платежах» и «По стоимости услуг»"}


def _card(title, kind, value, period, source, action, caveat):
    return dict(title=title, kind=kind, amount="" if value is None else ex._rub(value),
                period=period, source=source, action=action, caveat=caveat)


def _review(books: list[bytes], *, skip_foreign_only=False) -> tuple[list[dict], list[str]]:
    """Up to three Russian actions. Missing evidence is not a zero or an inferred refund.

    At most two consecutive source months and one YM store. Other readable XLSX
    layouts are ignored; ambiguous recognized workbooks raise ReportError.
    """
    if not isinstance(books, list) or any(not isinstance(raw, bytes) for raw in books):
        raise ReportError("Ожидается список исходных книг XLSX.")
    unique = dict.fromkeys(books)
    if len(unique) > 32 or sum(map(len, unique)) > 8 * MAX_BYTES:
        raise ReportError("Слишком большой комплект исходных книг.")
    net, services, orders = {}, {}, []
    items, declared_orders, stores = set(), set(), set()
    for raw in unique:
        sheets = read_xlsx(raw)
        if not _looks_ym(sheets):
            continue
        r = ym.parse_workbook(sheets)
        stores.add(r.external_store_id)
        if r.format == "ym_orders":
            keys = _order_items(sheets)
            if items & keys or declared_orders.intersection(r.periods) or len(orders) == 2:
                raise ReportError("Пересекающиеся или неоднозначные версии отчёта по заказам.")
            items.update(keys)
            declared_orders.update(r.periods)
            orders.append(r)
            continue
        if r.format not in {"ym_netting", "ym_services"}:
            raise ReportError("Неоднозначная форма Яндекс Маркета.")
        target = net if r.format == "ym_netting" else services
        if not r.scope or r.scope in target:
            raise ReportError("Неоднозначный месяц или несколько версий одной месячной формы ЯМ.")
        if r.format == "ym_netting":
            ids, groups = ex._trace(sheets)
            net[r.scope] = (r, ex._parts(r) if r.reported_total is not None else None, ids, groups)
        else:
            services[r.scope] = (r, _service_repeats(sheets, r))

    if skip_foreign_only and unique and not stores:
        return [], []  # A mixed-market caller has no YM finding to display.
    if len(stores) > 1 or None in stores:
        raise ReportError("В комплекте должны быть формы одного магазина Яндекс Маркета.")
    months = sorted(net.keys() | services.keys())
    if len(months) > 2:
        raise ReportError("Для записки выберите не более двух месяцев.")
    if len(months) == 2:
        a, b = (date.fromisoformat(m + "-01") for m in months)
        if (b.year - a.year) * 12 + b.month - a.month != 1:
            raise ReportError("Для сравнения нужны последовательные календарные месяцы.")
    if len(net) == 2 and net[months[0]][2] & net[months[1]][2]:
        raise ReportError("Одна транзакция заявлена в разных месяцах.")
    # Only independently matched item references prove a document discrepancy.
    # Withhold the ordinary note: neither of two contradictory amounts is confirmable.
    order_refs = ex._buyer_refs(orders)
    net_refs = ex._buyer_refs([r for r, _, _, _ in net.values()])
    differences = []
    for month, (r, _, _, _) in net.items():
        for key, amounts in ex._buyer_refs([r]).items():
            if key not in order_refs or amounts == order_refs[key]:
                continue
            if len(net_refs[key]) != 1 or len(order_refs[key]) != 1:
                raise ReportError("Неоднозначная ссылка на платёж; суммы двух форм нельзя сопоставить.")
            payment, order = amounts[0], order_refs[key][0]
            differences.append((abs(payment - order), month, payment, order))

    period = " → ".join(months)
    if differences:
        _, month, payment, order = max(differences)
        return [_card("Расхождение документов по одной и той же ссылке на платёж", "discrepancy",
                      payment-order, month, _LINK, "Сверьте этот платёж с первичными документами.",
                      f"«О платежах» — {ex._rub(payment)}, «По заказам» — {ex._rub(order)}. "
                      f"Разница (первый отчёт минус второй): {ex._rub(payment-order)}. "
                      "Сумма не подтверждена; это не доказывает недоплату. "
                      f"Ссылок с расхождением: {len(differences)}. Показана наибольшая разница по модулю.")], []
    if not months:
        return [_card("Недостаточно данных: нет месячных отчётов", "missing", None, "", _BOTH,
                      "Загрузите формы за два последовательных месяца.",
                      "Без месячных отчётов суммы и изменение сальдо неизвестны.")], []
    actions, notes = [], []
    largest_movement = ZERO
    if len(net) == 2 and all(net[m][1] is not None for m in months):
        m1, m2 = months
        first, before, _, previous = net[m1]
        second, after, _, groups = net[m2]
        incomplete = any(r.incomplete_payment_links for r in (first, second, *orders))
        unmatched = bool(orders) and (net_refs.keys() != order_refs.keys()
                                      or any(len(v) != 1 for v in net_refs.values()))
        unknown_debit = previous is None or groups is None
        questionable_ref = bool(groups and orders) and any(k not in order_refs or k not in net_refs for k in groups)
        split = bool(groups) and any(len(v) > 1 for v in groups.values())
        if unknown_debit or (after[1] and (before[1] != after[1] or incomplete or unmatched or questionable_ref or split)):
            verified, advice = ex._refund_advice(first, second, before, after, groups if previous is not None else None, orders)
            if unmatched:
                advice += " Не все исходные платежи имеют однозначную пару в двух формах."
            actions.append(_card("Наибольший подтверждённый возврат" if verified is not None else
                                 "Недостаточно данных для привязки возвратов", "observation" if verified is not None
                                 else "missing", verified, m2, _LINK, advice,
                                 f"Возвраты платежей и компенсаций по отчёту: {ex._rub(-after[1])}. "
                                 "Итог категории не является суммой отдельного возврата."))
        elif incomplete or unmatched:
            reason = "неполные реквизиты платежей" if incomplete else "реквизиты платежей без однозначной пары"
            actions.append(_card("Недостаточно данных для сверки платежей", "missing", None, period, _LINK,
                                 f"Уточните {reason}.", "Сумма по неподтверждённым связям неизвестна; "
                                 "месячные контрольные итоги от этого не меняются."))
        if before != after:
            largest_movement = max(abs(y - x) for x, y in zip(before, after))
            changes = "; ".join(f"{label}: {ex._rub(y - x)}" for label, x, y in zip(ex._LABELS, before, after))
            instruction = ("Сальдо не изменилось; проверьте, какие операции компенсировали друг друга"
                           if first.total == second.total else "Разберите изменение сальдо")
            delta = second.total - first.total
            actions.append(_card("Изменение сальдо и состава операций", "observation", delta, period, _PAY,
                                 f"{instruction}: {ex._rub(first.total)} → {ex._rub(second.total)} "
                                 f"(изменение: {ex._rub(delta)}). Вклады операций: {changes}.",
                                 "Разбивка сошлась с контрольными итогами обоих месяцев; "
                                 "это изменение сальдо транзакций, а не прибыли или банковской выплаты."))
        else:
            notes.append(f'{m1} → {m2}, «О платежах»: сальдо {ex._rub(second.total)} и его составляющие не изменились.')
    else:
        known = "; ".join(f"{m}: " + ("нет формы" if m not in net else "нет контрольного итога"
                          if net[m][1] is None else ex._rub(net[m][0].total)) for m in months)
        actions.append(_card("Недостаточно данных для сравнения сальдо", "missing", None, period, _PAY,
                             "Запросите недостающую форму или контрольный итог за два соседних месяца.",
                             f"{known}. Изменение сальдо не рассчитано."))
    service_info, repeated, missing = [], {}, {}
    for m in months:
        if m not in services or services[m][0].reported_total is None:
            missing[m] = "нет формы" if m not in services else "нет контрольного итога"
            continue
        r, (copies, pos, neg) = services[m]
        service_info.append(f"{m}: {ex._rub(r.total)}")
        if copies:
            amounts = " и ".join(ex._rub(v) for v in (pos, neg) if v) or ex._rub(ZERO)
            repeated[m] = f"{m}: совпадающих строк сверх первого экземпляра — {copies}, сумма: {amounts}"
    spending = None
    if len(service_info) == 2:
        old, new = (services[m][0].total for m in months)
        # A relative ranking, not a seller budget: do not call every small change
        # material when larger settlement movements already occupy the note.
        if new > 0 and new > old and new - old >= largest_movement:
            spending = _card("Рост расходов на услуги", "expense", new-old, period, _SVC,
                             "Сопоставьте объём услуг и их стоимость.",
                             f"Рост расходов: {ex._rub(old)} → {ex._rub(new)} (изменение: {ex._rub(new-old)}). "
                             "Это расход по отчётам, не ошибка сверки. Не вычитать повторно из сальдо.")
    if repeated:
        caveat = ("; ".join(repeated.values()) + ". Совпадение не доказывает двойное списание; "
                  "сумма этих строк уже входит в итог услуг.")
        if spending:
            caveat += f" Рост стоимости услуг за эти месяцы: {ex._rub(new-old)}. Это расход, не доказательство переплаты."
        actions.append(_card("Совпадающие строки услуг требуют расшифровки", "missing", None,
                             " → ".join(repeated), _SVC, "Сверьте строки с расшифровкой акта.", caveat))
    elif spending:
        actions.append(spending)
    elif not actions and len(service_info) == 2:
        old, new = (services[m][0].total for m in months)
        if old != new:
            actions.append(_card("Изменение стоимости услуг", "observation", new-old, period, _SVC,
                                 "Сопоставьте расшифровки начислений.",
                                 f"{ex._rub(old)} → {ex._rub(new)} (изменение: {ex._rub(new-old)}). "
                                 "Не вычитать стоимость услуг повторно из сальдо."))
    if missing:
        gap = "; ".join(f"{m}: {reason}" for m, reason in missing.items()) + ". Неизвестная стоимость не равна нулю."
        if len(actions) == 3:
            actions[-1]["caveat"] += f" Недостаточно данных. «По стоимости услуг»: {gap}"
        else:
            actions.append(_card("Недостаточно данных о стоимости услуг", "missing", None, " → ".join(missing),
                                 _SVC, "Запросите отчёт с контрольным итогом.", gap))
    if service_info:
        notes.append("Стоимость услуг по отдельному отчёту — " + "; ".join(service_info) +
                     ". Не вычитать её повторно из сальдо.")
    if not actions:
        if not orders and (net_refs or any(parts and parts[1] for _, parts, _, _ in net.values())):
            actions.append(_card("Недостаточно данных для сверки платежей", "missing", None, period, _LINK,
                                 "Получите форму «По заказам» для сверки платежей.",
                                 "Сумма по неподтверждённым связям неизвестна."))
        else:
            actions.append(_card("По доступным данным ничего проверять не требуется", "observation", None,
                                 period, _BOTH, "", " ".join(notes)))
            notes = []
    if not orders and (net_refs or any(parts and parts[1] for _, parts, _, _ in net.values())):
        affected = next((c for c in actions if c["source"] == _LINK), actions[0])
        affected["caveat"] += " Форма «По заказам» отсутствует: связь с конкретным платежом не подтверждена."
    return actions, notes


def note(books: list[bytes]) -> str:
    """Render the same findings as the structured provider, with source totals for context."""
    findings, notes = _review(books)
    lines = []
    for i, c in enumerate(findings, 1):
        prefix = f"{i}. " if c["action"] else ""
        context = ", ".join(v for v in (c["period"], _SOURCE_LABELS[c["source"]]) if v)
        lines.append(f"{prefix}{c['title']}. {context}. {c['action']} {c['caveat']}".strip())
    return "\n".join(["Яндекс Маркет — приоритеты проверки.", *lines, *notes,
                      "Сальдо транзакций не является прибылью или подтверждением банковской выплаты."])

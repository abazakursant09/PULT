from decimal import Decimal


def performance(a, b):
    click = "Оплата за клик"
    order = "Продвижение с оплатой за заказ"
    sale = "Сумма реализации"
    refund = "Возврат суммы реализации"
    reverse = "Обратная логистика"
    labels = (click, order, sale, refund, reverse)

    def summarize(entries):
        amounts = dict.fromkeys(labels, Decimal(0))
        counts = dict.fromkeys(labels, 0)
        samples = {}
        for label, _, amount, line, _ in entries:
            if label not in amounts:
                continue
            amounts[label] += amount
            counts[label] += 1
            samples.setdefault(label, line)
        ads = amounts[click] + amounts[order]
        amounts["per_sale"] = -ads / counts[sale] if counts[sale] and (counts[click] or counts[order]) else None
        amounts["impact"] = ads + amounts[refund] + amounts[reverse] if all(counts[k] for k in (click,order,refund,reverse)) else None
        for label in labels:
            if not counts[label]:
                amounts[label]=None
        return amounts, counts, sorted(set(samples.values()))

    left, left_counts, left_refs = summarize(a)
    right, right_counts, right_refs = summarize(b)

    def fmt(value, money, delta=False):
        if value is None:
            return "н/д"
        if money:
            value = round(value, 2) or Decimal(0)
        number = format(value, ",.2f" if money else ",d").replace(",", " ").replace(".", ",")
        return ("+" if delta and value > 0 else "") + number + (" ₽" if money else "")

    rows = []

    def add(title, key, money=True):
        x, y = (left[key], right[key]) if money else (left_counts[key], right_counts[key])
        diff = y - x if x is not None and y is not None else None
        rows.append([title, fmt(x, money), fmt(y, money), fmt(diff, money, True)])

    add(sale, sale)
    add("Строк реализации", sale, False)
    add(click, click)
    add(order, order)
    add("Расход на рекламу на строку реализации", "per_sale")
    add(refund, refund)
    add("Строк возврата денег", refund, False)
    add(reverse, reverse)
    add("Строк обратной логистики", reverse, False)
    add("Влияние рекламы, возвратов и обратной логистики", "impact")

    impact = rows[-1][-1]
    ad_note = ""
    if all(left_counts[k] and right_counts[k] for k in (click,order,sale)):
        delta=left[click]+left[order]-right[click]-right[order]
        ad_note=(f"Расходы на продвижение: {fmt(delta,True,True)}. "
                 f"На строку реализации: {fmt(left['per_sale'],True)} → {fmt(right['per_sale'],True)}. "
                 "Это не окупаемость: в расчёте все продажи. ")
    mismatch = left_counts[refund] != left_counts[reverse] or right_counts[refund] != right_counts[reverse]
    return {
        "title": "Реклама, возвраты и обратная логистика",
        "lead": (
            ad_note + f"С учётом возвратов и обратной логистики изменение начислений: {impact}. "
            "Средние округляем после расчёта разницы."
        ),
        "rows": rows,
        "check": (
            ("Число строк возврата денег и обратной логистики различается. " if mismatch else
             "Совпадение числа строк не подтверждает связь операций. ")
            + "Сверьте даты и номера отправлений в реестре возвратов и детализации логистики. "
            "Для оценки рекламы сопоставьте заказы из отчёта по кампаниям с реализациями и возвратами."
        ),
        "refs": [left_refs, right_refs],
    }

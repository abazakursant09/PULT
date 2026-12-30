from decimal import Decimal


def settlement(a, b):
    """Сверка четырёх видов операций со знаками из отчёта."""
    labels = (
        "Вознаграждение за продажу",
        "Возврат вознаграждения",
        "Баллы за скидки",
        "Пересчёт стоимости услуг",
    )
    zero = Decimal(0)

    def collect(records):
        totals = {}
        examples = {}
        for label, _, amount, line, _ in records:
            if label not in labels:
                continue
            pair = totals.setdefault(label, [zero, zero])
            side = 0 if amount < 0 else 1
            pair[side] += amount
            examples.setdefault((label, amount.compare(zero)), line)
        return totals, list(dict.fromkeys(examples.values()))

    before, lines_a = collect(a)
    after, lines_b = collect(b)

    def money(value):
        if value is None:
            return "нет строк"
        value = round(value, 2) or zero
        sign = "+" if value > 0 else ""
        return sign + f"{value:,.2f}".replace(",", " ").replace(".", ",") + " ₽"

    def net(pair):
        return sum(pair, zero) if pair is not None else None

    def cell(pair):
        total = money(net(pair))
        return total

    def change(left, right):
        if left is None or right is None:
            return "—"
        return money(right - left)

    rows = []
    for label in labels:
        left, right = before.get(label), after.get(label)
        delta = change(net(left), net(right))
        # Односторонняя сумма входит в разницу выборок, но не доказывает
        # изменение начислений по этой статье.
        rows.append([label, cell(left), cell(right), delta])
        if any(p and all(p) for p in (left,right)):
            for i,side in enumerate(('в том числе списано','в том числе зачислено')):
                x,y = (p[i] if p else None for p in (left,right))
                rows.append(['↳ '+label+' · '+side,money(x),money(y),change(x,y)])

    def combined(data):
        if not data:
            return None
        return [sum(side, zero) for side in zip(*data.values())]

    first, last = combined(before), combined(after)
    for i, name in enumerate(("Всего списано", "Всего зачислено")):
        x = first[i] if first else None
        y = last[i] if last else None
        rows.append([name, money(x), money(y), change(x, y)])
    x, y = net(first), net(last)
    rows.append(["Итого по найденным строкам", money(x), money(y), change(x, y)])
    if first and last:
        lead = (
            f"Итог четырёх статей изменился на {money(y - x)}. "
            + ("В первом периоде есть баллы за скидки, во втором таких строк нет. "
               if labels[2] in before and labels[2] not in after else "")
            + ("Пересчёт услуг появился отдельно. Не считайте его заменой баллов без расшифровки."
               if labels[3] not in before and labels[3] in after else "")
        )
    else:
        lead = f"До: {money(x)}. После: {money(y)}. Недостаточно данных для сравнения."
    return {
        "title": "Комиссия, баллы и пересчёт услуг",
        "lead": lead,
        "rows": rows,
        "check": (
            "Сверьте баллы и вознаграждение с отчётами о реализации за оба месяца. Для пересчёта запросите у Ozon перечень исходных услуг и их даты. Отсутствие строк "
            "не подтверждает нулевую сумму. Итог только по этим четырём статьям — "
            "не сумма к выплате. По разнице нельзя судить об изменении ставки комиссии."
        ),
        "refs": [lines_a, lines_b],
    }

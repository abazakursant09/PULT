from decimal import Decimal


def concentration(a, b):
    """Сравнение расходов по отрицательным проводкам прямой логистики."""
    zero = Decimal(0)

    def collect(records):
        groups = {}
        for label, sku, amount, line, _ in records:
            if label != "Логистика" or amount >= 0:
                continue
            item = groups.setdefault(sku.strip(), [0, zero, line])
            item[0] += 1
            item[1] -= amount
        return groups

    before, after = collect(a), collect(b)

    def money(value):
        return f"{value:,.2f}".replace(",", " ").replace(".", ",").removesuffix(",00")

    def share(part, total):
        return f"{100 * part / total:.1f}%".replace(".", ",")

    def total(groups):
        return sum((item[1] for item in groups.values()), zero)

    def display(groups):
        return money(total(groups)) + " ₽" if groups else "нет списаний"

    lead = f"Прямая логистика: {display(before)} → {display(after)}."
    rows = []
    samples = []
    check = "Считаем списания, не заказы. Прочерк — нет строк списаний, а не подтверждённый ноль."
    if before and after:
        # Вклад в разницу выборок, включая односторонние наблюдения.
        def delta(sku):
            return after[sku][1] - (before[sku][1] if sku in before else zero)

        top = sorted(
            (sku for sku in after if sku and delta(sku) > 0),
            key=lambda sku: (-delta(sku), sku),
        )[:5]
        samples.extend(top)
        growth = total(after) - total(before)
        if growth:
            lead += f" {'Рост' if growth > 0 else 'Снижение'} на {money(abs(growth))} ₽."
        else:
            lead += " Общая сумма не изменилась."
        if top:
            contribution = sum(delta(sku) for sku in top)
            spend = sum(after[sku][1] for sku in top)
            lead += f" SKU в таблице: +{money(contribution)} ₽"
            if growth > 0:
                lead += f" ({share(contribution, growth)} чистого роста)"
            lead += f", {share(spend, total(after))} суммы прямой логистики второго периода."
            if contribution > growth > 0:
                lead += " Часть роста перекрыта снижением по другим строкам."
            check += " Сравните частоту и среднюю сумму за списание у лидеров."
        else:
            lead += " Среди известных SKU роста нет."

        for sku in top:
            old = before.get(sku)
            n, cost, _ = after[sku]
            count = str(old[0]) if old else "—"
            avg = money(old[1] / old[0]) if old else "—"
            rows.append([
                sku if old else sku + " (только сейчас)",
                f"{count}→{n}",
                f"{avg}→{money(cost / n)}",
                "+" + money(delta(sku)),
                share(cost, total(after)),
            ])

        for left, right, note in (
            (after, before, "Только после"),
            (before, after, "Только до"),
        ):
            keys = (left.keys() - right.keys()) - {""}
            if keys:
                largest = min(keys, key=lambda sku: (-left[sku][1], sku))
                samples.append(largest)
                amount = sum(left[sku][1] for sku in keys)
                lead += f" {note}: {len(keys)} SKU на {money(amount)} ₽, лидер — {largest}."
    else:
        lead += " Недостаточно данных для оценки роста по SKU."
        check += " Проверьте полноту выгрузок за оба периода."

    if "" in before or "" in after:
        def unknown(groups):
            return money(groups[""][1]) + " ₽" if "" in groups else "—"

        lead += f" Без SKU: {unknown(before)} → {unknown(after)} (включено в итог)."
        check += " Проверьте привязку строк без SKU."
        samples.insert(0, "")

    def refs(groups):
        keys = [*samples, *list(groups)[:5]]
        return list(dict.fromkeys(groups[k][2] for k in keys if k in groups))[:7]

    return {
        "title": "Какие SKU увеличили расходы на прямую логистику",
        "lead": lead,
        "heads": ["SKU", "Списаний", "Среднее, ₽", "Рост, ₽", "Доля после"],
        "rows": rows,
        "check": check,
        "refs": [refs(before), refs(after)],
    }

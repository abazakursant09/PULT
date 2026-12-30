from decimal import Decimal


def investigate(a, b, items):
    """Same denominator as the ranking: one charge per report row."""
    keys = {(item["kind"], item["sku"]) for item in items}

    def collect(rows):
        groups = {}
        for label, sku, amount, line, qty in rows:
            key = (label, sku)
            if key not in keys:
                continue
            units = Decimal(1)
            if amount >= 0 or units <= 0:
                groups[key] = None
                continue
            charges = groups.setdefault(key, [])
            if charges is not None:
                charges.append((-amount / units, line, units))
        return groups

    def stats(charges):
        charges.sort()
        half = sum(q for _, _, q in charges) / 2
        cumulative = Decimal(0)
        for i, (price, line, units) in enumerate(charges):
            cumulative += units
            if cumulative >= half:
                lines = str(line)
                if cumulative == half:
                    right, next_line, _ = charges[i + 1]
                    price = (price + right) / 2
                    lines += f", {next_line}"
                break
        return price, lines, charges[-1][0], charges[-1][1]

    def rub(price):
        return format(price, ".2f").replace(".", ",").removesuffix(",00") + " ₽"

    old, new = collect(a), collect(b)
    for item in items:
        key = (item["kind"], item["sku"])
        if not old.get(key) or not new.get(key):
            item.update(diagnosis="Недостаточно сопоставимых начислений.",
                        nextStep="Сверьте суммы, количество и сторно в обоих периодах.",
                        evidence="Медиана не рассчитана.")
            continue
        m0, mid0, high0, top0 = stats(old[key])
        m1, mid1, high1, top1 = stats(new[key])
        evidence = (
            f"За начисление. Раньше: медиана {rub(m0)} (стр. {mid0}), "
            f"максимум {rub(high0)} (стр. {top0}). "
            f"Сейчас: медиана {rub(m1)} (стр. {mid1}), "
            f"максимум {rub(high1)} (стр. {top1})."
        )
        if len(new[key]) == 1 or len(old[key]) == 1:
            period = ("В каждом периоде" if len(new[key]) == len(old[key])
                      else "Сейчас" if len(new[key]) == 1 else "Раньше")
            diagnosis = f"{period} только одна строка. Устойчивость роста оценить нельзя."
            step = (f"Сверьте сумму и количество в строке {top1} "
                    f"со строкой {top0} прошлого периода.")
        elif m1 > m0:
            diagnosis = f"Выросла и типичная сумма начисления (медиана): {rub(m0)} → {rub(m1)}."
            step = f"Сравните маршруты типичных начислений: стр. {mid0} → {mid1}. Максимум сейчас — {rub(high1)}, стр. {top1}."
        elif high1 > high0:
            diagnosis = "Средняя стоимость и максимум выросли, медиана не выросла."
            step = (f"Проверьте сумму и количество в строке {top1}. "
                    f"Сравните с прежним максимумом в строке {top0}.")
        else:
            diagnosis = "Средняя стоимость выросла, медиана и максимум не выросли."
            step = (f"Сравните число начислений выше прежней медианы "
                    f"({rub(m0)}) в обоих периодах. Начните со строки {top1}.")
        item.update(diagnosis=diagnosis, nextStep=step, evidence=evidence)

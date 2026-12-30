from decimal import Decimal


def leaders(a, b):
    adjustment = "Пересчёт стоимости услуг"

    def summarize(entries):
        balances, credits, samples = {}, {}, {}
        for label, sku, amount, line, _ in entries:
            if not sku:
                continue
            balances[sku] = balances.get(sku, Decimal(0)) + amount
            if label == adjustment:
                credits[sku] = credits.get(sku, Decimal(0)) + amount
            # Keep one large posting and one recalculation per SKU.
            for key in ((sku, None), (sku, adjustment)):
                if key[1] and label != adjustment:
                    continue
                if key not in samples or abs(amount) > samples[key][0]:
                    samples[key] = (abs(amount), line)

        positive = [sku for sku, value in balances.items() if value > 0]
        positive.sort(key=lambda sku: (-balances[sku], sku))
        top = positive[:5]
        total = sum(balances[sku] for sku in positive)
        shares = []
        for n in (1, 3, 5):
            part = sum(balances[sku] for sku in top[:n])
            shares.append(f"{100 * part / total:.1f}%".replace(".", ",") if total else "н/д")
        stressed = {sku: balances[sku] - max(0, credits.get(sku, 0)) for sku in top}
        refs = {samples[sku, None][1] for sku in top}
        refs.update(samples[sku, adjustment][1] for sku in top if credits.get(sku, 0) > 0)
        return balances, top, " / ".join(shares), stressed, sorted(refs)

    old, previous, share_a, _, refs_a = summarize(a)
    new, current, share_b, stress, refs_b = summarize(b)

    def rub(value):
        return format(value, ",.2f").replace(",", " ").replace(".", ",")

    rows = [
        [sku, rub(old[sku]) if sku in old else "н/д", rub(new[sku]), rub(stress[sku]),
         "Вошёл" if sku not in previous else f"{previous.index(sku) + 1}→{rank}"]
        for rank, sku in enumerate(current, 1)
    ]
    top_sum = sum(new[sku] for sku in current[:3])
    if current:
        stressed_sum = sum(stress[sku] for sku in current[:3])
        scenario = (
            f"Если убрать положительное сальдо по статье «{adjustment}», "
            f"сумма по тем же SKU (топ-{min(3, len(current))}): "
            f"{rub(top_sum)} → {rub(stressed_sum)} ₽. "
            "Сверьте зачисления с актами пересчёта перед пополнением запасов."
        )
    else:
        scenario = "Нет SKU с положительным сальдо. Проверьте привязку начислений и удержаний к SKU."

    return {
        "title": "Лидеры по положительному сальдо",
        "lead": (
            f"Доля топ-1 / 3 / 5 в сумме положительных сальдо: было {share_a}, стало {share_b}. "
            "Учтены все строки с SKU. Сальдо не равно прибыли."
        ),
        "heads": ["SKU", "Было, ₽", "Стало, ₽", "Без пересч. ₽", "Топ-5"],
        "rows": rows,
        "check": scenario,
        "refs": [refs_a, refs_b],
        "leader": current[0] if current else "",
        "exposure": str(int(top_sum * 100)) if current else None,
    }

from decimal import Decimal


def reverse(a, b):
    logistics = "Обратная логистика"
    refund = "Возврат суммы реализации"
    processing = "Обработка возвратов, отмен и невыкупов партнёрами"
    zero = Decimal(0)

    def collect(rows):
        costs, counts, lines = {}, {}, {}
        fee = zero
        for label, sku, amount, line, _ in rows:
            if label not in (logistics, refund, processing):
                continue
            key = (label, sku) if label != processing else (processing, "")
            lines.setdefault(key, line)
            if label == processing:
                fee -= amount
            else:
                counts[key] = counts.get(key, 0) + 1
                if label == logistics:
                    costs[sku] = costs.get(sku, zero) - amount
        return costs, counts, lines, fee

    def money(value):
        return format(value, ",.2f").replace(",", " ").replace(".", ",").removesuffix(",00")

    def pair(x, y):
        return f"{x} → {y}"

    old, counts_a, lines_a, fee_a = collect(a)
    new, counts_b, lines_b, fee_b = collect(b)
    growth = {sku: new.get(sku, zero) - old.get(sku, zero)
              for sku in old.keys() | new.keys() if sku}
    top = sorted((s for s in growth if growth[s] > 0 and s in old and s in new),
                 key=lambda s: (-growth[s], s))[:5]
    rows = []
    for sku in top:
        rows.append([
            sku,
            pair(money(old.get(sku, zero)), money(new.get(sku, zero))),
            "+" + money(growth[sku]),
            pair(counts_a.get((logistics, sku), 0), counts_b.get((logistics, sku), 0)),
            pair(counts_a.get((refund, sku), 0), counts_b.get((refund, sku), 0)),
        ])

    def sample(lines):
        keys = [(label, sku) for sku in top for label in (logistics, refund)]
        keys.extend([(logistics, ""), (processing, "")])
        return [lines[k] for k in keys if k in lines] or list(lines.values())[:3]

    total = pair(money(sum(old.values(), zero)) if old else '—', money(sum(new.values(), zero)) if new else '—')
    lead = f"По строкам «Обратная логистика»: {total} ₽. "
    if "" in old or "" in new:
        missing = pair(money(old.get("", zero)), money(new.get("", zero)))
        lead += f"Из них без SKU: {missing} ₽ (вне рейтинга). "
    lead += ("В таблице — рост по SKU со списаниями в обоих периодах. " if top
             else "Нет сопоставимых SKU с ростом. ")
    only_new = [s for s in new if s and s not in old]
    if only_new:
        lead += f"Только во втором периоде: {len(only_new)} SKU на {money(sum(new[s] for s in only_new))} ₽. "
    fees = pair(money(fee_a) if (processing,'') in lines_a else '—',money(fee_b) if (processing,'') in lines_b else '—')
    lead += f"Отдельно: «{processing}» — {fees} ₽. Прочерк — нет строк."
    return {
        "title": logistics,
        "lead": lead,
        "heads": ["SKU", "Расходы, ₽", "Рост, ₽", "Логист., стр.", "Возврат, стр."],
        "rows": rows,
        "check": (
            f"Было → стало. Сравните строки «{logistics}» и «{refund}» "
            "по номерам отправлений и датам. Разница в числе строк не объясняет рост. "
            "Чтобы различить возвраты, отмены и невыкупы, проверьте статусы отправлений: "
            "общая сумма обработки не даёт разбивки."
        ),
        "refs": [sample(lines_a), sample(lines_b)],
    }

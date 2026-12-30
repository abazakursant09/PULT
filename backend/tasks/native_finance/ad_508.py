from .general_508 import _TYPES


def advertising(a, b):
    """Расходы по найденным рекламным проводкам, в целых копейках."""
    click = "Оплата за клик"
    order = "Продвижение с оплатой за заказ"

    def period(records):
        costs = {}
        debits = credits = 0
        examples = {}
        for label, _, amount, line, _ in records:
            if _TYPES.get(label) == "Реклама":
                numerator, denominator = amount.as_integer_ratio()
                signed, remainder = divmod(numerator * 100, denominator)
                if remainder:
                    raise ValueError(f"Доли копейки в строке {line}")
                examples.setdefault((label, signed > 0), line)
                costs[label] = costs.get(label, 0) - signed
                debits += max(-signed, 0)
                credits += max(signed, 0)
        net = debits - credits if costs else None
        return costs, debits, credits, net, list(dict.fromkeys(examples.values()))

    def rub(cents):
        if cents is None:
            return "—"
        whole, fraction = divmod(abs(cents), 100)
        sign = "−" if cents < 0 else ""
        grouped = f"{whole:,}".replace(",", " ")
        return f"{sign}{grouped},{fraction:02d}"

    def column(data):
        costs, debits, credits, net, _ = data
        return [
            rub(costs.get(click)), rub(costs.get(order)),
            rub(debits if costs else None), rub(credits if costs else None),
            rub(net),
        ]

    prior, current = period(a), period(b)
    labels = [
        "За клик, ₽", "За заказ, ₽", "Списано, ₽", "Зачислено, ₽",
        "Чистый расход, ₽",
    ]
    rows = [list(row) for row in zip(labels, column(prior), column(current))]
    for label in sorted((prior[0].keys()|current[0].keys())-{click,order}):
        rows.insert(2,[label,rub(prior[0].get(label)),rub(current[0].get(label))])
    # Store ledger totals only. These records have no campaign-to-buyout link.
    before, spend = prior[3], current[3]
    if before is None or spend is None:
        lead = "Не хватает рекламных строк для сравнения периодов. Сверьте обе выгрузки."
    else:
        delta = spend - before
        lead = "Чистый расход не изменился."
        if delta:
            direction = "вырос" if delta > 0 else "снизился"
            lead = f"Чистый расход {direction} на {rub(abs(delta))} ₽."
    lead += " Расход — списания минус зачисления. Прочерк — нет данных, не ноль."
    if any(value is not None and value < 0 for value in (before, spend)):
        lead += " Отрицательный расход означает, что зачисления превысили списания."
    return {
        "title": "Реклама: проводки магазина",
        "lead": lead,
        "heads": ["Показатель", "До", "После"],
        "rows": rows,
        "check": (
            "Не подтверждена связь расходов с выкупами. Стоимость привлечения и "
            "окупаемость не рассчитаны. Сверьте ID кампании, расходы и позиции "
            "выкупов после возвратов за тот же период."
        ),
        "refs": [prior[4], current[4]],
        "before": str(before) if before is not None else None,
        "spend": str(spend) if spend is not None else None,
    }

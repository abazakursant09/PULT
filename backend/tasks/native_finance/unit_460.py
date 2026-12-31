from decimal import Decimal


def unit(a, b):
    sale = "Сумма реализации"
    shipping = "Логистика"
    ads = ("Оплата за клик", "Продвижение с оплатой за заказ")

    def summarize(entries):
        amounts, quantities, ad_cost, lines = {}, {}, {}, {}
        invalid = set()
        for label, sku, amount, line, qty in entries:
            sku = sku.strip()
            if label in ads:
                assigned = bool(sku)
                ad_cost[assigned] = ad_cost.get(assigned, Decimal(0)) - amount
                lines.setdefault(assigned, line)
            elif sku and label in (sale, shipping):
                key = (sku, label)
                amounts[key] = amounts.get(key, Decimal(0)) + amount
                lines.setdefault(key, line)
                if label == sale:
                    if qty is None or qty <= 0 or amount <= 0 or qty!=int(qty):
                        invalid.add(sku)
                    else:
                        quantities[sku] = quantities.get(sku, Decimal(0)) + qty

        per_unit = {}
        for sku, qty in quantities.items():
            if sku not in invalid and (sku, shipping) in amounts:
                # Charges are negative; retain positive logistics reversals.
                per_unit[sku] = (amounts[sku, sale] + amounts[sku, shipping]) / qty
        return per_unit, quantities, ad_cost, lines

    before, qty_a, ads_a, lines_a = summarize(a)
    after, qty_b, ads_b, lines_b = summarize(b)
    common = before.keys() & after.keys()
    drops = sorted((after[s] - before[s], s) for s in common if after[s] < before[s])
    top = drops[:5]

    def fmt(number):
        if number is None:
            return "н/д"
        return format(round(number, 2) or Decimal(0), ",.2f").replace(",", " ").replace(".", ",")

    def count(qty):
        return format(qty.normalize(), "f").replace(".", ",")

    rows = [
        [sku, f"{count(qty_a[sku])}→{count(qty_b[sku])}", fmt(before[sku]),
         fmt(after[sku]), fmt(change) if round(change, 2) else "−0,01…0"]
        for change, sku in top
    ]

    def ad_pair(assigned):
        return f"{fmt(ads_a.get(assigned))} → {fmt(ads_b.get(assigned))}"

    def sample(lines):
        picked = [lines[k] for k in (True, False) if k in lines]
        for _, sku in top:
            picked.extend((lines[sku, sale], lines[sku, shipping]))
        return sorted(set(picked))

    priority = ""
    negative = [s for s in common if after[s]<0]
    if negative:
        sku=min(negative,key=lambda s:(after[s]*qty_b[s],s))
        charges=[line for label,key,amount,line,_ in b if key.strip()==sku and label==shipping and amount<0]
        priority=(f"Сначала SKU {sku}: за второй период прямая логистика выше реализации на "
                  f"{fmt(-after[sku]*qty_b[sku])} ₽. Списаний: {len(charges)}, продано: {count(qty_b[sku])} ед. "
                  f"Сверьте отправления и даты выкупа (стр. {lines_b[sku, shipping]} и {lines_b[sku, sale]}). "
                  "Не снимайте товар с продажи по этому показателю: баллы и пересчёты сюда не входят. ")
    return {
        "title": "Где после доставки остаётся меньше на единицу",
        "lead": (
            f"Сопоставлено SKU: {len(common)}. Снижение у {len(drops)}. "
            "Из реализации вычитаем прямую логистику за период и делим на проданные единицы SKU. "
            "Это не прибыль и не расчёт по отдельным заказам. Реклама отдельно (₽, было → стало): "
            f"с SKU {ad_pair(True)}, без SKU {ad_pair(False)}. "
            "Без SKU расходы не распределяем. Нет строк — н/д."
        ),
        "heads": ["SKU", "Продано, ед.", "Было, ₽", "Стало, ₽", "Δ ₽/ед."],
        "rows": rows,
        "check": (
            (priority or ("Сравните цену продажи и доставку за единицу. " if top else
                          "Для сравнения нужны строки логистики и положительное количество в реализации за оба периода. "))
            +
            "Рекламу без SKU сверьте с отчётом по кампаниям."
        ),
        "refs": [sample(lines_a), sample(lines_b)],
    }

from decimal import Decimal


def ranking(a, b):
    """Negative postings are expenses. Never infer a rate from reversed charges."""
    zero = Decimal(0)

    def fmt(x):
        return format(x, ",.2f").replace(",", " ").replace(".", ",").removesuffix(",00")

    def group(rows, kind):
        groups = {}
        total = zero
        for label, sku, amount, line, qty in rows:
            if label != kind:
                continue
            total -= amount
            if not sku:
                continue
            count, cost, refs, valid = groups.get(sku, (zero, zero, [], True))
            units = Decimal(1)
            refs.append(line)
            groups[sku] = (count + units, cost - amount, refs,
                           valid and amount < 0 and units > 0)
        return groups, total

    def describe(count, cost):
        return f"{fmt(count)} строк × в среднем {fmt(cost / count)} ₽"

    ranked = []
    summary = []
    for kind, action in (
        ("Логистика", "Проверьте габариты, маршрут и тариф доставки."),
        ("Обратная логистика", "Проверьте маршрут и тариф обратной доставки."),
    ):
        old, first = group(a, kind)
        new, last = group(b, kind)
        comparable = sorted(s for s in old.keys() | new.keys()
                            if all(s not in g or g[s][3] for g in (old, new)))
        n0 = n1 = c0 = c1 = within = added = zero
        for sku in comparable:
            q0, v0, lines0, _ = old.get(sku, (zero, zero, [], True))
            q1, v1, lines1, _ = new.get(sku, (zero, zero, [], True))
            n0 += q0
            n1 += q1
            c0 += v0
            c1 += v1
            if not q0:
                added += v1
                continue
            if not q1:
                continue
            # Cross-multiply to avoid tiny false increases for equal rates.
            effect = (v1 * q0 - v0 * q1) / q0
            within += effect
            if effect > 0:
                ranked.append((effect, dict(
                    sku=sku, kind=kind, effectCents=str(int(round(effect,2)*100)),
                    before=describe(q0, v0),
                    after=describe(q1, v1), effect=f"+{fmt(effect)} ₽",
                    refs=[lines0, lines1], action=action,
                )))

        volume = (n1 - n0) * c0 / n0 if n0 else zero
        mix = c1 - c0 - round(volume,2) - round(within,2)
        other = last - first - (c1 - c0)
        summary.append(
            f"{kind}: расходы с {fmt(first)} до {fmt(last)} ₽, "
            f"изменение {fmt(last - first)} ₽. "
            f"Объём по прежней средней цене: {fmt(volume)} ₽; "
            f"изменение ассортимента: {fmt(mix)} ₽ "
            f"(расходы на новые SKU: {fmt(added)} ₽); "
            f"изменение средней стоимости внутри тех же SKU "
            f"с учётом снижений: {fmt(within)} ₽. "
            f"Вне расчёта факторов (нет SKU, сторно или спорное количество): "
            f"{fmt(other)} ₽."
        )
    ranked.sort(key=lambda pair: -pair[0])
    for _,item in ranked[:3]:
        prices=[]
        for rows in (a,b):
            records=[(-amt,line) for label,sku,amt,line,_ in rows if label==item['kind'] and sku==item['sku']]
            high,line=max(records)
            prices.append(f"стр. {line} — {fmt(high)} ₽")
        item["action"]=("Самые дорогие строки: "+" → ".join(prices)+". "
                        "По ID начисления найдите отправления и сравните склады и направления. "
                        "Если маршрут один, сверьте объём упаковки и тариф на дату услуги.")
    return dict(mix="\n".join(summary), items=[item for _, item in ranked],
                focus=fmt(sum((round(v,2) for v,_ in ranked[:3]),zero))+" ₽")

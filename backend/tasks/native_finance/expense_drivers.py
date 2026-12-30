from decimal import Decimal


def drivers(a, b):
    """Расходы показываем со знаком плюс, возврат удержания — с минусом."""
    zero = Decimal(0)
    sales = [0, 0]
    groups = {}
    names = {}
    for period, rows in enumerate((a, b)):
        for label, _, amount, _, qty in rows:
            key = " ".join(label.casefold().split())
            if key == "сумма реализации":
                sales[period] += 1
                continue
            names.setdefault(key, label)
            # Не смешиваем списания и возвраты даже при нулевом итоге.
            pair = groups.setdefault((key, amount > 0), [[zero, zero], [zero, zero]])
            pair[period][0] += 1
            pair[period][1] -= amount

    def number(x, places=2):
        x = round(x, places) or zero
        return f"{x:,.{places}f}".replace(",", " ").replace(".", ",")

    def count(x):
        return format(x.normalize(), "f")

    def change(x):
        return ("+" if round(x, 2) > 0 else "") + number(x)

    def percent(x):
        return number(x * 100) + "%"

    def growth(before, after):
        if not before:
            return "без изменений" if not after else "с нуля, процент не определён"
        if after == before:
            return "без изменений"
        return ("рост на " if after > before else "снижение на ") + percent(
            abs(after - before) / abs(before)
        )

    bridge = []
    old = new = volume = cancellations = zero
    has_delivery = False
    for (key, credit), ((n0, s0), (n1, s1)) in sorted(groups.items()):
        # Для новой или исчезнувшей услуги единственная известная цена
        # действует на весь объём. Остаток после округления относим к цене.
        avg0 = s0 / n0 if n0 else s1 / n1
        avg1 = s1 / n1 if n1 else avg0
        units = round((n1 - n0) * avg0, 2)
        delta = round(s1 - s0, 2)
        title = names[key]
        if credit:
            title += " (зачисление)"
        elif (key, True) in groups:
            title += " (списание)"
        if not n0:
            title += " — появилось"
        elif not n1:
            title += " — исчезло"
        if credit:
            continue
        bridge.append([
            title, f"{count(n0)} → {count(n1)}",
            f"{number(avg0) if n0 else '—'} → {number(avg1) if n1 else '—'}",
            change(units), change(delta - units), change(delta),
        ])
        if key in {"логистика","обратная логистика"}:
            has_delivery = True
            old += s0
            new += s1
            volume += units

    for (key,credit), ((_,s0),(_,s1)) in groups.items():
        if key in {"логистика - отмена начисления","обратная логистика - отмена начисления"} or (
                credit and key in {"логистика","обратная логистика"}):
            cancellations += s1 - s0
            old += s0
            new += s1
            has_delivery=True
    diff = new - old
    price = diff - volume - cancellations
    share = percent(volume / diff) + " изменения" if diff else "доля не определена"
    headline = (
        f"Логистика: {growth(old, new)}"
        if has_delivery else "В обоих периодах нет строк логистики."
    )
    comparison = ""
    if has_delivery and old > 0 and all(sales):
        gap = new * sales[0] - old * sales[1]
        if gap:
            direction = "выросли" if gap > 0 else "снизились"
            comparison = (f" На строку реализации расходы {direction} на {percent(abs(gap)/(old*sales[1]))}."
                          " Это не доказывает изменения тарифа или прибыли.")
        else:
            comparison = " Логистика изменилась пропорционально числу строк реализации."
    elif has_delivery:
        comparison = " Нет базы для сравнения темпов изменения."
    detail = (
        f"Число начислений: {change(volume)} ₽ ({share}). Средняя стоимость: {change(price)} ₽. Отмены: {change(cancellations)} ₽. "
        f"Строк «Сумма реализации»: {sales[0]} → {sales[1]} "
        f"({growth(Decimal(sales[0]), Decimal(sales[1]))}). Это не число заказов."
        f"{comparison}"
    )
    bridge.sort(key=lambda r: -Decimal(r[-1].replace(' ','').replace(',','.')))
    return dict(headline=headline, detail=detail, bridge=bridge)

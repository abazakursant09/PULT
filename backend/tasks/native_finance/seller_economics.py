from decimal import Decimal


def economics(a, b):
    """Compare signed seller ledger entries without allocating shared charges."""
    def category(label):
        s = " ".join(label.casefold().replace("ё", "е").split())
        if s=="сумма реализации":
            return "sales"
        if s=="возврат суммы реализации":
            return "returns"
        if s=="возврат вознаграждения":
            return "commission"
        if s=="оплата за клик":
            return "ads"
        if s=="эквайринг":
            return "acquiring"
        if "бонус" in s or "балл" in s:
            return "bonus"
        if "комисси" in s and ("продаж" in s or "реализац" in s or s == "комиссия"):
            return "commission"
        if "вознаграждение" in s and "продаж" in s:
            return "commission"
        if s=="пересчет стоимости услуг" or any(x in s for x in ("компенсац", "возмещ", "перерасчет", "корректиров")):
            return "adjustments"
        if s in {"логистика","обратная логистика","логистика - отмена начисления","обратная логистика - отмена начисления"}:
            return "shipping"
        if "реклам" in s or "продвижен" in s:
            return "ads"
        if s in ("возврат", "возвраты", "сторно продаж", "сторно продажи") or s.startswith(
            ("возврат товара", "возврат покупател", "возврат от покупател")
        ):
            return "returns"
        if s in ("продажа", "продажи", "продажа товара", "реализация", "реализация товара"):
            return "sales"
        return "other"

    def summarize(rows):
        totals = dict.fromkeys(
            ("sales", "shipping", "ads", "acquiring", "commission", "returns",
             "bonus", "adjustments", "count", "return_count", "unassigned", "other"),
            Decimal(0),
        )
        totals['seen']=set()
        for label, sku, amount, _, _qty in rows:
            key = category(label)
            totals['seen'].add(key)
            if not sku:
                totals["unassigned"] += 1
            if key == "other":
                totals[key] += 1
                continue
            totals[key] += amount
            if key == "sales":
                totals["count"] += 1
            elif key == "returns":
                totals["return_count"] += 1
        sales, count = totals["sales"], totals["count"]
        totals["average"] = sales / count if count else None
        totals["per_line"] = -totals["shipping"] / count if count and 'shipping' in totals['seen'] else None
        totals["share"] = -100 * totals["shipping"] / sales if sales > 0 and 'shipping' in totals['seen'] else None
        return totals

    before, after = summarize(a), summarize(b)
    metrics = []

    def fmt(value, unit, delta=False):
        if value is None:
            return "н/д"
        value = round(value, 2 if unit else 0) or Decimal(0)
        number = format(value, ",.2f" if unit else ",.0f").replace(",", " ").replace(".", ",")
        if delta and value > 0:
            number = "+" + number
        return number + (" " + unit if unit else "")

    for key, title, unit in (
        ("sales", "Сумма продаж", "₽"),
        ("count", "Строк продаж", ""),
        ("average", "Средняя сумма строки продажи", "₽"),
        ("shipping", "Логистика", "₽"),
        ("per_line", "Расход на логистику на строку продажи", "₽"),
        ("share", "Доля логистики в продажах", "%"),
        ("ads", "Реклама и продвижение", "₽"),
        ("acquiring", "Эквайринг", "₽"),
        ("commission", "Комиссия за продажу (нетто)", "₽"),
        ("returns", "Возвраты", "₽"),
        ("return_count", "Строк возвратов", ""),
        ("bonus", "Бонусы", "₽"),
        ("adjustments", "Компенсации и перерасчёты", "₽"),
    ):
        x, y = before[key], after[key]
        if key not in ('per_line','share','count','return_count','average'):
            if key not in before['seen']: x=None
            if key not in after['seen']: y=None
        change = y - x if x is not None and y is not None else None
        metrics.append([title, fmt(x, unit), fmt(y, unit),
                        fmt(change, "п.п." if unit == "%" else unit, True)])

    notes = [
        "Продажи до возвратов. Среднее и логистика рассчитаны на строку, не на заказ или штуку. "
        "Для проверки нужны отчёт о заказах и детализация реализации с количеством и ID заказа.",
        "Суммы со знаком отчёта, комиссия за продажу — с учётом обратных проводок. "
        "Н/д — нет строк или базы. Изменение баллов и пересчёты проверьте до сравнения комиссий и ставок.",
        "Для доли и расхода на строку логистика взята с обратным знаком. "
        "Сверьте прямую и обратную доставку по отчёту о логистике.",
    ]
    if before["share"] is None or after["share"] is None:
        notes.append("Без положительной суммы продаж доля не определена; без строк продаж нет и среднего.")
    if before["count"] and after["count"]:
        notes.append(
            "Изменение продаж: строк " + fmt(after["count"] - before["count"], "", True)
            + ", средняя сумма " + fmt(after["average"] - before["average"], "₽", True) + "."
        )
    if before["ads"] or after["ads"]:
        notes.append("Для оценки отдачи рекламы нужен отчёт по кампаниям с расходами и связанными заказами.")
    if before["unassigned"] or after["unassigned"]:
        notes.append("Строк без SKU: " + fmt(before["unassigned"], "") + " → "
                     + fmt(after["unassigned"], "") + ". Не распределяйте их по товарам без расшифровки.")
    if before["other"] or after["other"]:
        notes.append("Прочие строки включены в общую сумму, но не в категории выше: " + fmt(before["other"], "")
                     + " → " + fmt(after["other"], "") + ".")
    if any(t["return_count"] or t["bonus"] or t["adjustments"] for t in (before, after)):
        notes.append("Сопоставьте реестр возвратов и расшифровку бонусов, компенсаций и перерасчётов "
                     "с датами исходных продаж: проводки могут относиться к другому периоду.")
    return {"metrics": metrics, "notes": notes}

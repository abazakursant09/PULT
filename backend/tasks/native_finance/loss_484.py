def diagnose(old, new):
    """Describe signed SKU postings in kopecks without imputing missing periods."""
    def rub(value):
        whole, cents = divmod(abs(value), 100)
        amount = f"{whole:,}".replace(",", " ")
        if cents:
            amount += f",{cents:02d}"
        return ("−" if value < 0 else "") + amount + " ₽"

    def sales(period):
        qty = period["qty"]
        if qty is not None and qty > 0:
            return f"Продажи: {qty} шт."
        parts = period["parts"]
        if any(parts.get(label, 0) > 0 for label in (
            "Сумма реализации", "Выручка", "Выручка от реализации", "Продажа"
        )):
            return "Есть начисления за продажи, количество не подтверждено."
        if parts and all(value <= 0 for value in parts.values()) and period["net"] < 0:
            return "По статьям только списания, начислений за продажи не видно."
        return "Продажи по этим данным не подтверждены."

    if old is None and new is None:
        return dict(reason="По SKU нет строк в обоих периодах.",
                    check="Проверьте код SKU и даты выгрузок.")

    current = new if new is not None else old
    net = current["net"]
    compare = old is not None and new is not None
    if compare:
        delta = net - old["net"]
        change = ("снизилось на " + rub(-delta) if delta < 0 else
                  "выросло на " + rub(delta) if delta > 0 else "не изменилось")
        reason = f"Сальдо {change} ({rub(old['net'])} → {rub(net)})."
        if net < 0:
            reason += " Сальдо отрицательное."
    else:
        missing = "первом" if old is None else "втором"
        reason = f"В {missing} периоде нет строк по SKU. Сальдо за доступный период: {rub(net)}."
    status = sales(current)
    reason += " " + status

    parts = current["parts"]
    previous = old["parts"] if compare else {}
    changes = {label: parts.get(label, 0) - previous.get(label, 0)
               for label in parts.keys() | previous.keys()}
    adverse = {label: value for label, value in changes.items() if value < 0 and label in parts}
    if compare and "Баллы за скидки" in previous and "Баллы за скидки" not in parts:
        reason += " В новом отчёте нет строк баллов за скидки. Это не доказывает потерю баллов."
    prefix = "Наибольший минус к прошлому периоду" if compare else "Крупнейшие списания"
    if not adverse and net < 0:
        adverse = {label: value for label, value in parts.items() if value < 0}
        prefix = "Крупнейшие списания сейчас"
    top = sorted(adverse, key=lambda label: (adverse[label], label))[:2]
    if top:
        detail = "; ".join(f"«{label}» {rub(adverse[label])}" for label in top)
        reason += f" {prefix}: {detail}."

    checks = []
    if not compare:
        checks.append(f"Проверьте даты и фильтр SKU в {missing} периоде.")
    if not current["qty"]:
        checks.append("Сверьте продажи и даты начислений с заказами.")
    if top:
        label = top[0]
        samples = []
        for name, period in (("раньше", old), ("сейчас", new)):
            if period is not None:
                lines = period["refs"].get(label, [])[:2]
                if lines:
                    samples.append(f"{name} стр. " + ", ".join(map(str, lines)))
        where = " (" + "; ".join(samples) + ")" if samples else ""
        checks.append(f"Сверьте суммы по статье «{label}»{where}.")
        if label in ("Логистика", "Обратная логистика"):
            checks.append(f"За второй период начислений по этой статье: {len(current['refs'][label])}. Сопоставьте отправления с выкупами и отменами по датам.")
        if label=="Возврат суммы реализации":
            checks.append("Сопоставьте возвраты с исходными продажами: они могут относиться к другому месяцу.")
    return dict(reason=reason, check=" ".join(checks) or
                "Сравните количество проданных единиц и суммы начислений за оба периода.")

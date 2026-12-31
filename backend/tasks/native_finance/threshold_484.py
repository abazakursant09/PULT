def threshold(new):
    """Return whole kopecks per sold unit, rounded down."""
    result = {"ceiling": None, "stress": None}
    notes = []
    if not new or not new["count"]:
        notes.append("Нет строк за период — предел себестоимости не рассчитан.")
    else:
        qty = new["qty"]
        net = new["net"]
        credit = new["parts"].get("Пересчёт стоимости услуг", 0)
        if qty is None or qty <= 0:
            notes.append("Нет подтверждённого количества проданных штук — проверьте строки реализации.")
        if net <= 0:
            notes.append("Сальдо нулевое или отрицательное — запаса на себестоимость нет.")
        if qty is not None and qty > 0 and net > 0:
            result["ceiling"] = str(net // qty)
            notes.append("Верхняя граница себестоимости на штуку — сальдо на проданную штуку с округлением вниз до копейки.")
            if credit > 0:
                if net > credit:
                    result["stress"] = str((net - credit) // qty)
                    notes.append("Второй предел исключает положительный пересчёт стоимости услуг.")
                else:
                    notes.append("Без положительного пересчёта стоимости услуг сальдо не выше нуля.")
        if credit > 0:
            notes.append("Зачисление за пересчёт может не повториться. Это проверка чувствительности, не прогноз.")
    notes.append("Это не прибыль. Расходы вне отчёта снижают предел. Себестоимость возвращённых товаров не оценивалась.")
    result["note"] = " ".join(notes)
    return result

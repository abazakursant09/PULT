def limit(baseline: int | None, sold_before: int | None,
          current: int | None, sold_now: int | None) -> dict:
    """Estimate savings and the largest whole-kopeck expense leaving a gain."""
    values = (baseline, sold_before, current, sold_now)
    if any(value is None for value in values):
        return dict(gross=None, cap=None, note="Не хватает данных о продажах или расходах на перевозку.")
    if any(type(value) is not int or value < 0 for value in values):
        return dict(gross=None, cap=None, note="Расходы и продажи должны быть целыми неотрицательными числами.")
    if not sold_before or not sold_now:
        return dict(gross=None, cap=None, note="Для сравнения нужны продажи в обоих периодах.")

    gross = baseline * sold_now // sold_before - current
    if gross <= 0:
        return dict(gross=gross, cap=None, note="При текущем объёме продаж положительной экономии нет.")
    return dict(gross=gross, cap=gross - 1, note="При расходах в пределах лимита останется минимум одна копейка экономии.")

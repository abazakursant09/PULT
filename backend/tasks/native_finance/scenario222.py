def scenario(avoidable, units, prevented, expense) -> dict:
    """Estimate net savings in kopecks from the avoidable fees for all units."""
    values = (avoidable, units, prevented, expense)
    if any(value is None for value in values):
        return dict(net=None, note="Недостаточно данных для расчёта экономии.")
    if any(type(value) is not int or value < 0 for value in values):
        return dict(net=None, note="Укажите суммы в копейках и количество в штуках целыми неотрицательными числами.")
    if units == 0 or prevented > units:
        return dict(net=None, note="Проверьте число возвратов и количество предотвращённых возвратов.")

    net = avoidable * prevented // units - expense
    return dict(net=net, note="Оценка по средним устранимым расходам на единицу за вычетом затрат на меру.")

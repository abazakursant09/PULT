"""Compare two closed batches of the same SKU in integer kopecks."""


def _complete(batch):
    if not isinstance(batch, dict):
        return False
    inspected, defects, loss = (batch.get(k) for k in ("inspected", "defects", "loss"))
    return (all(type(v) is int for v in (inspected, defects, loss))
            and inspected > 0 and 0 <= defects <= inspected and loss >= 0)


def control(previous: dict, current: dict, expense: int) -> dict:
    if not _complete(previous) or not _complete(current):
        return dict(net=None, note="Проверьте число осмотренных и бракованных единиц "
                                   "и потери после компенсаций в обеих партиях.")
    if type(expense) is not int or expense < 0:
        return dict(net=None, note="Укажите неотрицательные затраты на меру в копейках.")

    baseline = previous["loss"] * current["inspected"] // previous["inspected"]
    return dict(
        net=baseline - current["loss"] - expense,
        note="Потери прошлой партии после компенсаций пересчитаны на число осмотренных "
             "единиц текущей партии с округлением вниз до копейки. Из результата вычтены "
             "текущие потери и затраты на меру. Сравнение не доказывает причинную связь.",
    )

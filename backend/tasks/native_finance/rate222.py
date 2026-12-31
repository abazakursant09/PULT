"""Compare returned units within two caller-matched sales cohorts."""

MIN_SOLD = 30


def _bps(sold, returned):
    if type(sold) is not int or type(returned) is not int:
        return None
    if sold <= 0 or not 0 <= returned <= sold:
        return None
    # Nearest basis point, with exact halves rounded up.
    return (returned * 20_000 + sold) // (2 * sold)


def rate(sold, returned, base_sold, base_returned) -> dict:
    """Caller must match product scope and time allowed for returns.

    The 30-unit floor limits the effect of one return to 1/30 of a cohort.
    An alert flags an increase for review, not statistical significance.
    """
    current = _bps(sold, returned)
    base = _bps(base_sold, base_returned)
    alert = False
    if current is None or base is None:
        note = ("Нужны целые количества в каждом периоде: продажи больше нуля, "
                "возвраты от нуля до числа проданных единиц.")
    elif min(sold, base_sold) < MIN_SOLD:
        note = (f"Для сравнения нужно не менее {MIN_SOLD} проданных единиц в каждом "
                "периоде: при меньшем объёме один возврат меняет долю более чем на 3,33 п. п.")
    else:
        delta = returned * base_sold - base_returned * sold
        alert = delta > 0
        change = "выросла" if alert else "снизилась" if delta < 0 else "не изменилась"
        note = (f"Доля возвратов в штуках {change} до округления. "
                "Сравнение требует одинакового состава товаров и срока наблюдения за возвратами.")
    return dict(bps=current, baseBps=base, alert=alert, note=note)

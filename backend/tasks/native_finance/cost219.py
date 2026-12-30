def cost(forward, reverse, other, credit) -> dict:
    """Amounts in kopecks. Credit covers linked logistics only, never goods refunds."""
    charges = (forward, reverse, other)
    if any(type(value) is not int or value < 0 for value in charges):
        return dict(gross=None, net=None, reason="Не все расходы на логистику известны.")

    gross = sum(charges)
    if type(credit) is not int or credit < 0:
        return dict(gross=gross, net=None, reason="Сумма возмещения за логистику неизвестна.")
    if credit > gross:
        return dict(gross=gross, net=None, reason="Возмещение превышает расходы на логистику.")
    return dict(gross=gross, net=gross - credit, reason="Учтено только возмещение за логистику.")

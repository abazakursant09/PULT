"""Reorder deadline relative to a closing stock snapshot, not the system clock."""
from datetime import date, timedelta


def _hold(reason):
    return dict(order=None, arrival=None, reason="HOLD: " + reason)


def due(end, stock, sold, days, lead, safety, incoming) -> dict:
    if not isinstance(end, str):
        return _hold("Укажите дату остатка в формате ГГГГ-ММ-ДД.")
    try:
        closing = date.fromisoformat(end)
    except ValueError:
        return _hold("Проверьте календарную дату остатка.")
    if closing.isoformat() != end:
        return _hold("Нужна дата остатка в формате ГГГГ-ММ-ДД.")
    if type(incoming) is not int or incoming < 0:
        return _hold("Подтвердите количество товара в пути.")
    if incoming:
        return _hold("Нужна дата прибытия товара в пути.")
    if any(type(n) is not int or n < 0 for n in (stock, sold, days, lead, safety)):
        return _hold("Проверьте остаток, продажи, дни, срок поставки и страховой запас.")
    if not days or not sold:
        return _hold("Нужны положительные продажи и число дней наблюдения.")

    # First closing balance at or below safety. Do not extrapolate into the past.
    offset = (max(0, stock - safety) * days + sold - 1) // sold
    try:
        arrival = closing + timedelta(days=offset)
        order = arrival - timedelta(days=lead)
    except OverflowError:
        return _hold("Дата вне календарного диапазона. Проверьте темп и срок поставки.")

    if order <= closing:
        reason = "Срок заказа прошёл. Проверьте возможность ускоренной поставки."
    else:
        reason = "Закажите не позднее расчётной даты, чтобы пополнить запас к порогу резерва."
    if stock <= safety:
        reason = "Порог резерва уже достигнут. Поставка нужна не позднее даты остатка. " + reason
    return dict(order=order.isoformat(), arrival=arrival.isoformat(), reason=reason)

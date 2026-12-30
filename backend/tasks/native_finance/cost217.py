"""Стоимость недостачи по одной строке receipt216.report, в копейках."""


def cost(receipt, unit_cost=None):
    if not isinstance(receipt, dict) or receipt.get("status") not in ("short", "complete", "over"):
        return dict(missing=None, value=None, reason="Нет итоговых данных приёмки.")

    packed, received = receipt.get("packed"), receipt.get("received")
    if any(type(n) is not int or n < 0 for n in (packed, received)):
        return dict(missing=None, value=None, reason="Проверьте, сколько единиц упаковано и принято.")

    missing = max(packed - received, 0)
    if type(unit_cost) is not int or unit_cost <= 0:
        return dict(missing=missing, value=None,
                    reason="Укажите себестоимость единицы в целых копейках больше нуля.")
    return dict(missing=missing, value=missing * unit_cost,
                reason="Склад принял меньше, чем упаковано." if missing else "Недостачи нет.")

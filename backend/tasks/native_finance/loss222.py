"""Return costs in kopecks. A reversal of seller revenue is not a loss."""
from collections import Counter


def _amount(value):
    return type(value) is int and value >= 0


def loss(items: list) -> dict:
    """Known is the subtotal of complete, uniquely addressed returns."""
    if not isinstance(items, list) or not items:
        return dict(total=None, known=0, avoidable=None, note="Нет строк возвратов для расчёта.")

    addresses = Counter(row["address"] for row in items
                        if isinstance(row, dict) and isinstance(row.get("address"), str))
    known = avoidable = confirmed = 0
    for row in items:
        if not isinstance(row, dict):
            continue
        address = row.get("address")
        if (not isinstance(address, str) or not address or address.strip() != address
                or addresses[address] != 1 or row.get("status") not in ("open", "closed")):
            continue
        outstanding = row.get("outstanding")
        if row["status"] == "closed":
            if outstanding is not None and (not _amount(outstanding) or outstanding != 0):
                continue
            outstanding = 0
        fees = row.get("fees")
        net = fees.get("net") if isinstance(fees, dict) else None
        if not _amount(outstanding) or not _amount(net):
            continue
        known += outstanding + net
        confirmed += 1

        charges = row.get("charges")
        if not isinstance(charges, dict) or not all(_amount(charges.get(k)) for k in ("reverse", "credit")):
            avoidable = None
        elif avoidable is not None:
            freight = max(charges["reverse"] - charges["credit"], 0)
            avoidable = avoidable + freight if freight <= net else None

    if confirmed != len(items):
        return dict(total=None, known=known, avoidable=None,
                    note="Итог неизвестен: проверьте повторы и неподтверждённые возвраты.")
    note = ("Нельзя выделить обратную доставку за вычетом возмещений." if avoidable is None
            else "Учтены непокрытая себестоимость и логистика. Возврат выручки не добавлен.")
    return dict(total=known, known=known, avoidable=avoidable, note=note)

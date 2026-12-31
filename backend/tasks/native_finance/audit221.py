"""Disputed payment evidence by exact order and SKU within one shop."""
from collections import Counter, defaultdict

from .match220 import _key, _text


def audit(events: list) -> dict:
    """Return HOLD reasons only. A reversal's parent is the original payment ID."""
    owners = defaultdict(list)
    for event in events:
        if _text(event.get("id")):
            owners[event["id"]].append(event)

    holds = {}
    reversed_by_id = Counter()
    for event in events:
        kind = event.get("kind")
        if kind not in ("payment", "reversal"):
            continue
        key = _key(event)
        op = event.get("id")
        value = event.get("value")
        valid = True
        if not _text(op):
            holds[key] = "Нет идентификатора денежной операции."
            valid = False
        elif len(owners[op]) != 1:
            for owner in owners[op]:
                holds[_key(owner)] = "Повтор идентификатора операции."
            valid = False
        if type(value) is not int or value <= 0 or not _text(event.get("ref")):
            holds.setdefault(key, "Проверьте сумму и источник денежной операции.")
            valid = False
        if kind == "payment":
            continue

        parent = event.get("parent")
        if not _text(parent):
            holds.setdefault(key, "У сторно нет явной ссылки на исходную выплату.")
            continue
        targets = owners.get(parent, [])
        if len(targets) != 1 or targets[0].get("kind") != "payment":
            holds.setdefault(key, "Исходная выплата для сторно не найдена однозначно.")
            continue
        payment = targets[0]
        if _key(payment) != key:
            reason = "Заказ или артикул сторно не совпадает с исходной выплатой."
            holds.setdefault(key, reason)
            holds.setdefault(_key(payment), reason)
            continue
        if valid and type(payment.get("value")) is int:
            reversed_by_id[parent] += value
            if reversed_by_id[parent] > payment["value"]:
                holds.setdefault(key, "Сумма сторно превышает исходную выплату.")

    holds.pop(None, None)
    return holds

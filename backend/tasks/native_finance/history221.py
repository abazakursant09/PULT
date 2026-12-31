"""Review hints between two return snapshots of the same marketplace and store."""
from collections import defaultdict


def _facts(row):
    return tuple(row.get(key) for key in ("order", "sku", "amount", "qty"))


def history(previous: list, current: list) -> list:
    by_id = defaultdict(set)
    addresses = defaultdict(set)
    for old in previous:
        facts = _facts(old)
        if old.get("id"):
            by_id[old["id"]].add(facts)
        if old.get("address") and all(facts[:2]):
            addresses[facts[:2]].add(old["address"])

    result = []
    for item in current:
        row = item.copy()
        row.pop("historyHold", None)
        row.pop("historyNote", None)
        facts = _facts(row)
        prior = by_id.get(row.get("id"))
        locations = addresses.get(facts[:2])
        address = row.get("address")
        if prior and prior != {facts}:
            row["historyHold"] = (
                "Для того же ID операции в прошлой загрузке отличаются заказ, SKU, "
                "сумма или количество. Сверьте исходные строки возврата."
            )
        elif address and locations and (len(locations) > 1 or address not in locations):
            row["historyNote"] = (
                "В прошлой загрузке есть другая строка возврата по этому заказу и SKU. "
                "Сверьте операции отдельно: совпадение не подтверждает закрытие возврата."
            )
        result.append(row)
    return result

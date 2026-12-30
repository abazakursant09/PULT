"""One check per SKU, ranked by capital in excess free stock, never by projected gain."""
from .expense_audit import rub


def _positive(n):
    return type(n) is int and n > 0


def _class(value, allowed):
    return value if isinstance(value, str) and value in tuple(allowed) else "?"


def assess(items) -> list[str]:
    """Use the upstream excess and classifications for one store and period."""
    unique, conflicts = {}, set()
    market = None
    for row in items:
        sku = row.get("sku")
        if not isinstance(sku, str) or not sku.strip():
            return ["Сверьте артикулы: есть строка без SKU."]
        sku = sku.strip()
        if market is None:
            market = row.get("market")
        if market not in ("wildberries", "ozon", "yandex") or row.get("market") != market:
            return ["Сверьте площадку: для очереди нужен один магазин."]
        prior = unique.setdefault(sku, row)
        if prior != row or any(type(prior.get(k)) is not type(row.get(k))
                               for k in ("extra", "value", "stock", "cost")):
            conflicts.add(sku)

    ranked, checks = [], []
    for sku, row in sorted(unique.items()):
        if sku in conflicts:
            checks.append(f"SKU {sku}: сверить расходящиеся строки товара.")
            continue
        extra, value = row.get("extra"), row.get("value")
        if type(extra) is int and extra == 0 and (value is None or value == 0):
            continue
        stock, cost = row.get("stock"), row.get("cost")
        if not (_positive(extra) and _positive(stock) and extra <= stock):
            checks.append(f"SKU {sku}: сверить свободный остаток и расчёт излишка.")
            continue
        if not (_positive(cost) and _positive(value) and value == extra * cost):
            checks.append(f"SKU {sku}: сверить себестоимость единицы и стоимость излишка.")
            continue

        abc = _class(row.get("abc"), "ABC")
        xyz = _class(row.get("xyz"), "XYZ")
        # A tie is a review policy, not a financial score: volatile first,
        # then protect high-revenue items before altering replenishment.
        priority = (-value, "ZYX?".index(xyz), "ABC?".index(abc), sku)
        action = {
            "Z": "сверьте всплески спроса перед повторной закупкой",
            "Y": "сверьте колебания продаж и дату следующей поставки",
            "X": "сверьте объём следующей закупки с темпом продаж",
            "?": "проверьте продажи по полным неделям до изменения закупки",
        }[xyz]
        if abc == "A":
            action += "; проверьте риск дефицита"
        elif abc == "C":
            action += "; уточните возможность переноса заказа"
        ranked.append((priority, f"SKU {sku} · {abc}{xyz} · в излишке {extra} шт. на {rub(value)}: {action}."))

    return [("Сначала: " if i == 0 else "") + line
            for i, (_, line) in enumerate(sorted(ranked))] + checks

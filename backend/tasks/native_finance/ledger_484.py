from decimal import Decimal


def ledger(rows):
    """Aggregate signed postings by exact SKU; absent SKUs stay absent."""
    result = {}
    invalid_qty = set()
    source_net = 0
    for label, sku, amount, line, qty in rows:
        if not isinstance(amount, Decimal) or not amount.is_finite():
            raise ValueError(f"Некорректная сумма в строке {line}")
        # Integer arithmetic avoids rounding under the caller's Decimal context.
        numerator, denominator = amount.as_integer_ratio()
        kopecks, remainder = divmod(numerator * 100, denominator)
        if remainder:
            raise ValueError(f"Доли копейки в строке {line}")
        source_net += kopecks
        if sku not in result:
            result[sku] = {"net": 0, "qty": None, "count": 0, "parts": {}, "refs": {}}
        entry = result[sku]
        entry["net"] += kopecks
        entry["count"] += 1
        parts = entry["parts"]
        parts[label] = parts.get(label, 0) + kopecks
        entry["refs"].setdefault(label, []).append(line)

        if label == "Сумма реализации" and sku not in invalid_qty:
            if (
                isinstance(qty, Decimal)
                and qty.is_finite()
                and qty > 0
                and qty == qty.to_integral_value()
            ):
                entry["qty"] = (entry["qty"] or 0) + int(qty)
            else:
                # Never report a partial unit total, regardless of row order.
                invalid_qty.add(sku)
                entry["qty"] = None

    for entry in result.values():
        if (
            sum(entry["parts"].values()) != entry["net"]
            or entry["parts"].keys() != entry["refs"].keys()
            or sum(map(len, entry["refs"].values())) != entry["count"]
        ):
            raise ValueError("Не сходятся суммы или строки по SKU")
    if (
        sum(item["net"] for item in result.values()) != source_net
        or sum(item["count"] for item in result.values()) != len(rows)
    ):
        raise ValueError("Не сходятся общая сумма или число строк")
    return result

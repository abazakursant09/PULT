"""Match evidence within one shop. An unconfirmed balance is not proof of loss."""
from collections import Counter, defaultdict


def _text(value):
    return isinstance(value, str) and bool(value) and value.strip() == value


def _key(row):
    pair = row.get("order"), row.get("sku")
    return pair if all(map(_text, pair)) else None


def _result(status, reason, refs, paid=None, missing=None):
    return dict(status=status, reason=reason, paid=paid, missing=missing, refs=refs)


def _resolve(qty, events, ids):
    refs = list(dict.fromkeys(e["ref"] for e in events if _text(e.get("ref"))))
    stock = paid = None
    for event in events:
        kind, value = event.get("kind"), event.get("value")
        if (not _text(event.get("id")) or ids[event["id"]] != 1
                or not _text(event.get("ref")) or type(value) is not int or value <= 0
                or kind not in ("stock", "payment", "reversal")):
            return _result("hold", "Повтор или некорректные данные события.", refs)
        if kind == "stock":
            stock = (stock or 0) + value
        else:
            paid = (paid or 0) + (value if kind == "payment" else -value)

    known = type(qty) is int and qty > 0
    if (paid is not None and paid < 0) or (known and stock is not None and stock > qty):
        return _result("hold", "Сторно превышает выплаты или поступление превышает возврат.", refs)
    if not known or stock is None:
        return _result("review", "Нужно сверить количество возврата и поступление на склад.", refs, paid)
    if stock == qty:
        return _result("closed", "Поступление на склад подтверждено полностью.", refs, paid, 0)
    return _result("review", "Поступление подтверждено частично. Остаток требует сверки.",
                   refs, paid, qty - stock)


def match(rows, events) -> dict:
    pairs = Counter(map(_key, rows))
    addresses = Counter(r.get("address") for r in rows)
    row_ids = Counter(r.get("id") for r in rows if _text(r.get("id")))
    ids = Counter(e.get("id") for e in events if _text(e.get("id")))
    grouped = defaultdict(list)
    for event in events:
        grouped[_key(event)].append(event)

    result = {}
    for row in rows:
        address, key = row.get("address"), _key(row)
        if not _text(address):
            continue
        if (addresses[address] > 1 or row_ids[row.get("id")] > 1
                or (key and pairs[key] > 1)):
            result[address] = _result("hold", "Неоднозначная строка возврата или повтор.", [])
        elif key is None:
            result[address] = _result("review", "Нужны точные номер заказа и артикул.", [])
        else:
            result[address] = _resolve(row.get("qty"), grouped[key], ids)
    return result

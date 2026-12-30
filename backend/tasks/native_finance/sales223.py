"""Unit totals for a single store and SKU. Store isolation belongs to the caller."""


def _unknown(note):
    return dict(sold=None, returned=None, note=note)


def sales(rows: list) -> dict:
    if not isinstance(rows, list) or not rows:
        return _unknown("Нет строк продаж для сверки.")

    seen = {}
    sold = {}
    returned = {}
    sku = None
    for row in rows:
        if not isinstance(row, dict) or row.get("kind") not in ("sale", "return"):
            return _unknown("Не определён тип операции.")
        if any(not isinstance(v, str) or not v or v.strip() != v
               for v in (row.get("order"), row.get("sku"), row.get("id"))):
            return _unknown("Нужны однозначные номер заказа, SKU и ID операции.")
        qty = row.get("qty")
        if type(qty) is not int or qty <= 0:
            return _unknown("Количество должно быть целым положительным числом.")
        if sku is not None and row["sku"] != sku:
            return _unknown("В строках разные SKU.")
        sku = row["sku"]
        op, order = row["id"], row["order"]
        if op in seen:
            if seen[op] != row:
                return _unknown("Один ID операции относится к разным строкам.")
            continue
        seen[op] = row
        if row["kind"] == "sale":
            if order in sold:
                return _unknown("Для заказа найдено несколько разных продаж одного SKU.")
            sold[order] = qty
        else:
            returned[order] = returned.get(order, 0) + qty

    for order, qty in returned.items():
        if order not in sold:
            return _unknown("Для возврата не найдена исходная продажа.")
        if qty > sold[order]:
            return _unknown("По заказу возвращено больше единиц, чем продано.")
    return dict(sold=sum(sold.values()), returned=sum(returned.values()),
                note="По переданным строкам одного SKU, без повторов операций.")

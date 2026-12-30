def freight(goods: int, terms: dict) -> dict:
    """Quote one supplier order without changing its merchandise amount."""
    invalid = dict(charge=None, gap=None, note="Проверьте сумму заказа и условия доставки.")
    if not isinstance(terms, dict) or "free" not in terms:
        return invalid
    minimum, fee, free = terms.get("minimum"), terms.get("freight"), terms["free"]
    if any(type(v) is not int or v < 0 for v in (goods, minimum, fee)):
        return invalid
    if free is not None and (type(free) is not int or free < 0):
        return invalid

    gap = None if free is None else max(0, free - goods)
    if goods < minimum:
        return dict(charge=None, gap=gap, note="Не достигнута минимальная сумма заказа у поставщика.")
    if gap == 0 or fee == 0:
        return dict(charge=0, gap=gap, note="Доставка бесплатная.")
    return dict(charge=fee, gap=gap, note="Доставка начислена один раз на заказ поставщику.")

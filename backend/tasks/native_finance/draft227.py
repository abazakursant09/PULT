"""Build a single supplier's multi-product purchase draft."""
from .order226 import order


def draft(supplier, rows) -> bytes:
    if not isinstance(supplier, str) or not supplier.strip() or not isinstance(rows, list):
        raise ValueError("Проверьте поставщика и строки заказа.")
    seen = set()
    lines = []
    for row in rows:
        if not isinstance(row, dict) or row.get("supplier") != supplier:
            raise ValueError("Заказ должен содержать строки одного поставщика.")
        article, unit = row.get("article"), row.get("unit")
        if not isinstance(article, str) or not isinstance(unit, str):
            raise ValueError("Артикул и единица измерения должны быть текстом.")
        key = (article.strip(), unit.strip())
        if key in seen:
            raise ValueError("Повтор артикула с той же единицей измерения.")
        seen.add(key)
        lines.append(dict(article=article, sku=row.get("product"), unit=unit,
                          qty=row.get("qty"), price=row.get("price"), ref=row.get("ref")))
    return order(supplier, lines)

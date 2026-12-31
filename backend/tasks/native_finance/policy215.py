"""Describe uploaded clues without treating them as proof of an outcome."""

_MARKETS = {"wildberries": "Wildberries", "ozon": "Ozon", "yandex": "Яндекс Маркет"}
_PROOF = {
    "sale": ("продажа", "отчёт о продажах"),
    "fee": ("удержание", "детализация удержания"),
    "receipt": ("приёмка", "акт приёмки"),
    "transfer": ("перемещение", "акт перемещения"),
}
_FIELDS = {
    "batch": "партия", "sku": "артикул", "day": "дата",
    "qty": "количество", "ref": "ссылка на документ",
}


def policy(market, rows):
    if market not in _MARKETS:
        raise ValueError("Неизвестная площадка")
    parts = [f"{_MARKETS[market]}. В загруженном файле:"]
    if not rows:
        parts.append("нет записей об операциях.")
    for kind, (name, proof) in _PROOF.items():
        group = [row for row in rows if row.get("kind") == kind]
        if not group:
            continue
        missing = [label for field, label in _FIELDS.items()
                   if any(row.get(field) in (None, "") for row in group)]
        parts.append(f"{name} — строк: {len(group)}.")
        if missing:
            parts.append("Не во всех строках указаны данные: " + ", ".join(missing) + ".")
        parts.append(f"Для сверки: {proof}.")
    if any(row.get("kind") not in _PROOF for row in rows):
        parts.append("Есть строки без распознанного типа операции. Нужен первичный документ.")
    if not any(row.get("kind") == "receipt" for row in rows):
        parts.append("Записи о приёмке нет. Для подтверждения приёмки нужен акт приёмки.")
    parts.append("По этим записям нельзя установить причину изменения продаж.")
    return " ".join(parts)

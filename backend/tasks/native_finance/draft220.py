def _text(value):
    if type(value) is int:
        return str(value)
    return " ".join(value.split()) if isinstance(value, str) else ""


def draft(row: dict) -> str:
    """Prepare a support enquiry without treating a refund as proof of loss."""
    if not isinstance(row, dict) or row.get("status") not in ("open", "hold"):
        return ""

    lines = ["Здравствуйте! Помогите проверить возврат товара."]
    market = _text(row.get("market"))
    names = {"wildberries": "Wildberries", "ozon": "Ozon", "yandex": "Яндекс Маркет"}
    if market:
        lines.append(f"Площадка: {names.get(market, market)}")
    for key, label in (("order", "Заказ"), ("sku", "Артикул (SKU)")):
        value = _text(row.get(key))
        if value:
            lines.append(f"{label}: {value}")

    refs = row.get("refs")
    sources = [row.get("ref")] + (refs if isinstance(refs, list) else [])
    unique = list(dict.fromkeys(filter(None, map(_text, sources))))
    if unique:
        lines.append("Для сверки: " + "; ".join(unique))

    if row["status"] == "open":
        missing, outstanding = row.get("missing"), row.get("outstanding")
        if type(missing) is int and missing > 0:
            lines.append(f"По нашей сверке не подтверждено поступление на склад: {missing} шт.")
        if type(outstanding) is int and outstanding > 0:
            rub, kop = divmod(outstanding, 100)
            lines.append(f"Расчётный остаток к сверке: {rub},{kop:02d} руб.")
        lines.append("Подскажите, поступил ли товар на склад и предусмотрена ли компенсация. "
                     "Если выплата уже проведена, укажите дату и номер операции.")
    else:
        if _text(row.get('reason')).startswith('Количество расходится:'):
            lines.append(_text(row['reason']))
        lines.append("Просим сверить складское поступление и операции по компенсации, "
                     "указать номера документов и уточнить, есть ли расхождения.")
    return "\n".join(lines)

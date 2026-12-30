def rating(rows: list[dict]) -> dict:
    """Rate batches for one action and SKU. Round mean error half up in kopecks."""
    batches = {}
    for row in rows:
        batch = row.get("batch")
        forecast, net = row.get("forecast"), row.get("net")
        if not isinstance(batch, str) or not batch.strip():
            raise ValueError("Invalid batch")
        if type(forecast) is not int or forecast <= 0 or type(net) is not int:
            raise ValueError("Expected positive forecast and signed net in integer kopecks")
        pair = (forecast, net)
        if batches.setdefault(batch, pair) != pair:
            raise ValueError(f"Conflicting values for batch {batch}")

    count = len(batches)
    total = hits = 0
    for forecast, net in batches.values():
        error = abs(forecast - net)
        total += error
        hits += error * 5 <= forecast

    mae = None
    label = "Недостаточно данных"
    if count >= 3:
        mae = (total + count // 2) // count
        label = f"Попаданий в пределах 20%: {hits} из {count}"
    return {"count": count, "mae": mae, "label": label, "hits": hits}

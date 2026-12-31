from datetime import date


def trust(rows: list[dict]) -> dict:
    """Assess the latest five closed batches for one SKU and decision."""
    invalid = dict(level="unknown", reason="Некорректные данные", hits=0, count=0)
    if not isinstance(rows, list):
        return invalid
    batches = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("status", "ok") != "ok":
            return invalid
        batch, end = row.get("batch"), row.get("end")
        forecast, net = row.get("forecast"), row.get("net")
        if not isinstance(batch, str) or not batch.strip() or not isinstance(end, str):
            return invalid
        if type(forecast) is not int or forecast <= 0 or type(net) is not int:
            return invalid
        try:
            if date.fromisoformat(end).isoformat() != end:
                return invalid
        except ValueError:
            return invalid
        record = (end, forecast, net)
        if batches.setdefault(batch.strip(), record) != record:
            return dict(invalid, reason="Конфликт данных партии")

    # At a tied cutoff, include misses first to avoid overstating trust.
    outcomes = [(end, abs(net - forecast) * 5 > forecast)
                for end, forecast, net in batches.values()]
    recent = sorted(outcomes, reverse=True)[:5]
    count = len(recent)
    misses = sum(miss for _, miss in recent)
    if count < 3:
        level, reason = "unknown", "Нужно минимум три партии"
    elif misses >= 2:
        level, reason = "low", "Повторные отклонения свыше 20%"
    elif count == 5 and misses == 0:
        level, reason = "high", "Все пять партий в пределах 20%"
    elif misses:
        level, reason = "medium", "Одно отклонение свыше 20%"
    else:
        level, reason = "medium", "Меньше пяти партий"
    return dict(level=level, reason=reason, hits=count - misses, count=count)

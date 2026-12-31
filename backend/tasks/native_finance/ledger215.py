from datetime import date


_DATES = ("start", "end", "deadline")
_PUBLIC = ("sku", "batch", *_DATES, "decision", "status")
_MONEY = ("forecast", "net", "variance")


def ledger(history: list[dict]) -> list[dict]:
    """Project one scoped learn213 history, refusing invalid or conflicting rows."""
    if not isinstance(history, list):
        return []
    seen = {}
    summaries = []
    for row in history:
        if not isinstance(row, dict):
            return []
        item = {k: row.get(k) for k in _PUBLIC}
        if any(type(v) is not str or not v or v.strip() != v or not v.isprintable()
               for v in item.values()):
            return []
        if item["decision"] not in ("fast", "move") or item["status"] not in ("ok", "hold", "pending"):
            return []
        try:
            if any(date.fromisoformat(item[k]).isoformat() != item[k] for k in _DATES):
                return []
        except ValueError:
            return []
        if not item["start"] <= item["deadline"] <= item["end"]:
            return []

        money = {k: row[k] for k in _MONEY if k in row}
        if any(type(v) is not int for v in money.values()) or money.get("forecast", 1) <= 0:
            return []
        if item["status"] == "ok":
            if len(money) != 3 or money["variance"] != money["net"] - money["forecast"]:
                return []
            item.update(money)

        key = item["sku"], item["batch"]
        # Check even redacted amounts for conflicts, without returning them.
        if key in seen:
            if seen[key] != (item, money):
                return []
            continue
        seen[key] = item, money
        summaries.append(item)
    return summaries

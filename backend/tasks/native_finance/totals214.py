"""Summarize final learn213 history for one market and store."""


def totals(history):
    seen = {}
    net = forecast = count = 0
    for row in history:
        if not isinstance(row, dict):
            raise ValueError("Invalid history row")
        key = row.get("sku"), row.get("batch")
        if not all(isinstance(v, str) and v and v == v.strip() for v in key):
            raise ValueError("Invalid SKU or batch")

        confirmed = row.get("status") == "ok"
        if confirmed:
            actual, plan, delta = (row.get(k) for k in ("net", "forecast", "variance"))
            if not all(type(v) is int for v in (actual, plan, delta)):
                raise ValueError("Expected integer kopecks")
            if plan <= 0 or delta != actual - plan:
                raise ValueError("Invalid forecast or variance")

        if key in seen:
            if seen[key] != row:
                raise ValueError("Conflicting history for SKU and batch")
            continue
        seen[key] = row
        if confirmed:
            count += 1
            net += actual
            forecast += plan

    return dict(net=net if count else None, forecast=forecast if count else None,
                variance=net - forecast if count else None,
                count=count, pending=len(seen) - count)

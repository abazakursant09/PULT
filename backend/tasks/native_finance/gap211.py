from datetime import date, timedelta


def gap(end, stock, sold, days, eta) -> dict | None:
    """Whole units short after closing end and before the delivery morning."""
    if any(type(n) is not int for n in (stock, sold, days)):
        return None
    if stock < 0 or sold < 0 or days <= 0:
        return None
    try:
        closed = date.fromisoformat(end)
        arrival = date.fromisoformat(eta)
    except (TypeError, ValueError):
        return None
    if closed.isoformat() != end or arrival.isoformat() != eta or arrival <= closed:
        return None

    n = (arrival - closed).days - 1
    units = sold * n // days - stock
    if units <= 0:
        return {"units": 0, "first": None, "span": 0}

    # First k with floor(sold * k / days) >= stock + 1.
    offset = ((stock + 1) * days + sold - 1) // sold
    first = closed + timedelta(days=offset)
    return {"units": units, "first": first.isoformat(), "span": (arrival - first).days}

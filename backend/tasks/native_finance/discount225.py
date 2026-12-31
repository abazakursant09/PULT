def discount(price, cap, qty) -> dict:
    """Return the minimum discount needed to meet a per-unit price cap."""
    if (any(type(value) is not int for value in (price, cap, qty))
            or price <= 0 or cap < 0 or qty <= 0):
        return dict(unit=None, total=None, bps=None)

    unit = max(0, price - cap)
    bps = (unit * 10_000 + price - 1) // price
    return dict(unit=unit, total=unit * qty, bps=bps)

"""Incremental benefit of accelerating one shipment, in integer kopecks."""


def express(units, fast_units, qty, gain, fee) -> dict | None:
    if any(type(n) is not int or n < 0 for n in (units, fast_units, qty, gain, fee)):
        return None
    if qty == 0 or fast_units > units:
        return None
    saved = min(qty, units - fast_units)
    net = saved * gain - fee
    return {"saved": saved, "net": net, "worth": net > 0}

def impact(old, new, qty, good) -> dict:
    """Profit change in kopecks for the whole lot and per usable unit."""
    if any(type(v) is not int or v <= 0 for v in (old, new, qty, good)) or good > qty:
        return dict(delta=None, unit=None)
    delta = (old - new) * qty
    return dict(delta=delta, unit=delta // good)

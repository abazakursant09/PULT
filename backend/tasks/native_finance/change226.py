def change(old, new) -> dict:
    """Signed kopecks and basis points, rounding half points away from zero."""
    if type(old) is not int or type(new) is not int or old <= 0 or new < 0:
        return dict(delta=None, bps=None)
    delta = new - old
    magnitude = (abs(delta) * 10_000 + old // 2) // old
    return dict(delta=delta, bps=-magnitude if delta < 0 else magnitude)

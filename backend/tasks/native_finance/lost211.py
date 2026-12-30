"""Potential forgone profit, not a confirmed loss."""

_MAX_SAFE = 2**53 - 1


def lost(units, gain) -> int | None:
    """Units not sold times positive profit per unit, in kopecks."""
    if type(units) is not int or type(gain) is not int:
        return None
    if not 0 <= units <= _MAX_SAFE or abs(gain) > _MAX_SAFE:
        return None
    amount = units * max(0, gain)
    return amount if amount <= _MAX_SAFE else None

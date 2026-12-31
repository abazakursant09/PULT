"""Expected availability delay in calendar days relative to the original promise."""
from datetime import date


def delay(end, promised, eta) -> int | None:
    raw = (end, promised, eta)
    try:
        dates = tuple(date.fromisoformat(value) for value in raw)
    except (TypeError, ValueError):
        return None
    if tuple(day.isoformat() for day in dates) != raw:
        return None
    closed, original, expected = dates
    if expected <= closed:
        return None
    return max(0, (expected - original).days)

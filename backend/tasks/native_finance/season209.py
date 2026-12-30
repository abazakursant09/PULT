"""Seasonal change in daily sales, with equal weight per comparable year."""
from calendar import monthrange
from datetime import date
from fractions import Fraction


def _month(start, end):
    first = date.fromisoformat(start)
    last = date.fromisoformat(end)
    length = monthrange(first.year, first.month)[1]
    if (first.isoformat() != start or last.isoformat() != end
            or first.day != 1 or last != first.replace(day=length)):
        raise ValueError
    return first, length


def season(history, start, end):
    """Return the exact mean of year-specific daily rate ratios, or None.

    Require the two immediately preceding years and use older complete pairs.
    No extrapolation across stockouts, conflicting snapshots or trend reversals.
    """
    if not isinstance(history, list):
        return None
    try:
        target, _ = _month(start, end)
        previous = target.month - 1 or 12
        pairs = {}
        for row in history:
            first = date.fromisoformat(row["start"])
            if first.month not in (target.month, previous):
                continue
            year = first.year + int(target.month == 1 and first.month == 12)
            if year >= target.year:
                continue
            _, length = _month(row["start"], row["end"])
            sold, available = row["sold"], row["availableDays"]
            if (type(sold) is not int or sold < 0
                    or type(available) is not int or available != length):
                return None
            rates = pairs.setdefault(year, {})
            rate = Fraction(sold, length)
            if rates.setdefault(first.month, rate) != rate:
                return None
    except (KeyError, TypeError, ValueError):
        return None

    ratios = []
    for year, rates in pairs.items():
        if len(rates) != 2:
            continue
        if not rates[previous]:
            return None
        ratios.append(rates[target.month] / rates[previous])
    if any(len(pairs.get(target.year - offset, {})) != 2 for offset in (1, 2)):
        return None
    if len({(r > 1) - (r < 1) for r in ratios}) != 1:
        return None
    coefficient = sum(ratios, Fraction()) / len(ratios)
    return coefficient.numerator, coefficient.denominator

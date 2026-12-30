"""Safety stock from fully observed periods of one SKU."""
from fractions import Fraction
from math import ceil


def buffer(periods, lead) -> int | None:
    if type(lead) is not int or lead < 0 or not isinstance(periods, list) or len(periods) < 3:
        return None
    sales = duration = 0
    peak = Fraction(0)
    for period in periods:
        if not isinstance(period, dict):
            return None
        sold, days, observed = (period.get(k) for k in ("sold", "days", "availableDays"))
        if any(type(n) is not int for n in (sold, days, observed)):
            return None
        if sold < 0 or days <= 0 or observed != days:
            return None
        sales += sold
        duration += days
        peak = max(peak, Fraction(sold, days))
    return ceil((peak - Fraction(sales, duration)) * lead)

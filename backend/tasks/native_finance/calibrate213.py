from fractions import Fraction
from statistics import median_low


def calibrate(rows, forecast) -> int | None:
    """Discount a kopeck forecast using vetted, closed batches from one scope."""
    if type(forecast) is not int or forecast < 0 or not isinstance(rows, list):
        return None
    ratios = {}
    for row in rows:
        if not isinstance(row, dict) or row.keys() != {"batch", "forecast", "net"}:
            return None
        batch, base, net = row["batch"], row["forecast"], row["net"]
        if not isinstance(batch, str) or not batch.strip() or batch.strip() in ratios:
            return None
        if type(base) is not int or base <= 0 or type(net) is not int:
            return None
        ratios[batch.strip()] = Fraction(net, base)
    if len(ratios) < 3:
        return None
    ratio = max(0, min(1, median_low(ratios.values())))
    return forecast * ratio.numerator // ratio.denominator

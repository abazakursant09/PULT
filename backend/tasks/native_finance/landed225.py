"""Landed cost of a purchase lot in integer kopecks."""


def landed(price, qty, defects, freight, packing, credit) -> dict:
    values = (price, qty, defects, freight, packing, credit)
    if (any(type(v) is not int or v < 0 for v in values)
            or qty == 0 or defects > qty or credit > price * defects):
        return dict(total=None, good=None, unit=None)

    total = price * qty + freight + packing - credit
    good = qty - defects
    unit = (total + good - 1) // good if good else None
    return dict(total=total, good=good, unit=unit)

def point(inspected, defects, loss) -> int | None:
    """Estimate kopecks per percentage point at the observed volume and loss rate."""
    if any(type(value) is not int for value in (inspected, defects, loss)):
        return None
    if not 0 < defects <= inspected or loss < 0:
        return None
    return loss * inspected // (100 * defects)

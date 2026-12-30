def limit(needed, stock, incoming, unit_cost, unit_gain):
    """Maximum additional units; cost and gain are integer kopecks per unit."""
    if any(type(n) is not int for n in (needed, stock, incoming, unit_cost, unit_gain)):
        return None
    if min(needed, stock, incoming) < 0 or unit_cost <= 0:
        return None
    if unit_gain <= 0:
        return 0
    return max(0, needed - stock - incoming)

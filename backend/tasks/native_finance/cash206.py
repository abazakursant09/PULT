def cash(free, reserve, settled, committed) -> dict | None:
    """Nonnegative integer kopecks. Settled proceeds are already in free."""
    if any(type(n) is not int or n < 0 for n in (free, reserve, settled, committed)):
        return None
    available = max(0, free - reserve - committed)
    return {"available": available, "released": min(available, settled)}

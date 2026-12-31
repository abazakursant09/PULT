def protect(stock, demand, safety, committed) -> int | None:
    """Units left after covering demand, safety stock and existing commitments."""
    if any(type(n) is not int or n < 0 for n in (stock, demand, safety, committed)):
        return None
    return max(0, stock - demand - safety - committed)

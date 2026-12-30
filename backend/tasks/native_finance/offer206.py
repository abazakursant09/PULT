def offer(qty, price, cost, bps, variable, storage, prices):
    """Same lot now vs later. Amounts in kopecks; storage covers the entire lot."""
    if (any(type(x) is not int or x < 0 for x in (qty, price, cost, bps, variable, storage))
            or not qty or not price or bps >= 10000 or not isinstance(prices, list)):
        return None

    def profit(p):
        fee = (p * bps + 5000) // 10000
        return (p - fee - cost - variable) * qty

    later = profit(price) - storage
    # On a rounding tie prefer the smaller discount.
    best = max(((profit(p), p) for p in prices if type(p) is int and 0 < p < price),
               default=None)
    if best is None or best[0] < 0 or best[0] <= later:
        return None
    now, chosen = best
    return dict(price=chosen, now=now, later=later, delta=now - later)

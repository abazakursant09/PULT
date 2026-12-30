def ceiling(net, target, qty, defects, freight, packing) -> int | None:
    """Maximum kopecks per purchased unit; net and target are per good unit."""
    if any(type(v) is not int or v < 0 for v in (net, target, qty, defects, freight, packing)):
        return None
    if defects >= qty:
        return None

    # Defects earn nothing but still incur the full purchase price.
    budget = (net - target) * (qty - defects) - freight - packing
    return budget // qty if budget >= 0 else None

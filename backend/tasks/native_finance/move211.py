"""Evaluate one transfer of confirmed surplus. All money is in kopecks."""


def move(units, extra, gain, donor_gain, fee):
    """Return candidate quantity and signed net effect, not an instruction to ship."""
    if any(type(n) is not int for n in (units, extra, gain, donor_gain, fee)):
        return None
    if units <= 0 or extra <= 0 or fee < 0:
        return None
    qty = min(units, extra)
    net = qty * (gain - max(0, donor_gain)) - fee
    return {"qty": qty, "net": net}

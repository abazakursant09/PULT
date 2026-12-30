def demand(before, after, control_before, control_after):
    """Describe sales relative to a control-scaled baseline, in whole units."""
    if any(type(n) is not int for n in (before, after, control_before, control_after)):
        return None
    if before <= 0 or control_before <= 0 or after < 0 or control_after < 0:
        return None

    expected = (before * control_after + control_before // 2) // control_before
    return dict(expected=expected, residual=after - expected, trend=expected - before)

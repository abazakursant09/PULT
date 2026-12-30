from tasks.native_finance.opportunity217 import opportunity


def test_stock_and_demand_limits_in_whole_kopecks():
    for stock, gap in ((3, 8), (8, 3), (3, 3)):
        result = opportunity(stock, 125, gap)
        assert result["units"] == 3 and result["potential"] == 375
        assert result["reason"]


def test_nonpositive_margin_preserves_units():
    for margin in (0, -125):
        result = opportunity(5, margin, 2)
        assert result["units"] == 2 and result["potential"] == 0


def test_zero_is_not_missing():
    for args in ((0, 125, 2), (5, 125, 0)):
        result = opportunity(*args)
        assert result["units"] == 0 and result["potential"] == 0


def test_missing_or_invalid_inputs_leave_estimate_unknown():
    cases = [(), (2, 125), (-1, 125, 2), (2, 125, -1)]
    for value in (None, True, False, 1.0, "1"):
        cases.extend([(value, 125, 2), (2, value, 2), (2, 125, value)])
    for args in cases:
        result = opportunity(*args)
        assert result["units"] is None and result["potential"] is None
        assert result["reason"]

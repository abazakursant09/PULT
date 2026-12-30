from tasks.native_finance.impact226 import impact


def test_savings_apply_to_all_purchased_units():
    assert impact(105, 100, 10, 8) == dict(delta=50, unit=6)


def test_price_increase_floors_negative_change():
    assert impact(100, 105, 10, 8) == dict(delta=-50, unit=-7)


def test_unchanged_price_and_fully_usable_lot():
    assert impact(100, 100, 10, 8) == dict(delta=0, unit=0)
    assert impact(100, 99, 10, 10) == dict(delta=10, unit=1)


def test_invalid_prices_or_quantities():
    unknown = dict(delta=None, unit=None)
    assert impact(100, 99, 10, 11) == unknown
    for index in range(4):
        for value in (None, 0, -1, True, False, 1.0, "1"):
            args = [100, 99, 10, 1]
            args[index] = value
            assert impact(*args) == unknown

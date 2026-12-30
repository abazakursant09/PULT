from tasks.native_finance.turn208 import turn


def test_full_days_without_rounding_daily_rate():
    assert turn(5, 3, 7)["days"] == 11
    assert turn(2, 1, 7)["days"] == 14
    assert turn(10, 10, 30)["days"] == 30


def test_empty_stock_and_partial_day_are_distinct():
    empty = turn(0, 10, 5)
    partial = turn(1, 10, 5)
    assert empty["days"] == partial["days"] == 0
    assert "нет" in empty["reason"]
    assert "менее" in partial["reason"]


def test_no_sales_is_not_unknown_sales():
    for stock in (0, 12):
        zero = turn(stock, 0, 7)
        unknown = turn(stock, None, 7)
        assert zero["days"] is unknown["days"] is None
        assert "продаж не было" in zero["reason"]
        assert zero["reason"] != unknown["reason"]


def test_invalid_inputs_have_no_coverage():
    assert turn(5, 3, 0)["days"] is None
    for value in (None, -1, True, 1.5, "3"):
        for result in (turn(value, 3, 7), turn(5, value, 7), turn(5, 3, value)):
            assert result["days"] is None
            assert result["reason"]

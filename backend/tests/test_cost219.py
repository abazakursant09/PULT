from tasks.native_finance.cost219 import cost


UNKNOWN = (None, -1, True, False, 0.0, "0")


def test_known_charges_and_linked_logistics_credit():
    result = cost(125, 70, 5, 35)
    assert result["gross"] == 200
    assert result["net"] == 165
    assert "логистику" in result["reason"]


def test_explicit_zero_and_full_credit():
    assert cost(0, 0, 0, 0)["net"] == 0
    assert cost(125, 0, 0, 0)["net"] == 125
    assert cost(125, 70, 5, 200)["net"] == 0


def test_unknown_charge_prevents_both_totals():
    for index in range(3):
        for value in UNKNOWN:
            charges = [125, 70, 5]
            charges[index] = value
            result = cost(*charges, credit=0)
            assert result["gross"] is None and result["net"] is None
            assert "расходы" in result["reason"]


def test_unknown_credit_preserves_gross():
    for value in UNKNOWN:
        result = cost(125, 70, 5, value)
        assert result["gross"] == 200 and result["net"] is None
        assert "неизвестна" in result["reason"]


def test_excess_credit_is_not_clamped():
    result = cost(125, 70, 5, 201)
    assert result["gross"] == 200 and result["net"] is None
    assert "превышает" in result["reason"]

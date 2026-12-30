from tasks.native_finance.move211 import move


def test_limit_by_deficit_or_protected_surplus_and_charge_fee_once():
    for units, extra in ((3, 8), (8, 3), (3, 3)):
        assert move(units, extra, 150, 40, 31) == {"qty": 3, "net": 299}


def test_donor_loss_is_not_additional_profit():
    assert move(4, 2, 101, -50, 1) == move(4, 2, 101, 0, 1) == {"qty": 2, "net": 201}


def test_break_even_and_negative_scenarios_keep_their_sign():
    assert move(2, 2, 100, 75, 50) == {"qty": 2, "net": 0}
    assert move(2, 2, 100, 75, 51) == {"qty": 2, "net": -1}
    assert move(3, 2, 50, 75, 0) == {"qty": 2, "net": -50}
    assert move(1, 2, -15, -20, 0) == {"qty": 1, "net": -15}


def test_no_transfer_or_invalid_inputs():
    for qty in (0, -1):
        assert move(qty, 2, 50, 25, 10) is None
        assert move(2, qty, 50, 25, 10) is None
    assert move(2, 2, 50, 25, -1) is None
    for index in range(5):
        for invalid in (None, True, 1.5, "1"):
            args = [2, 2, 50, 25, 10]
            args[index] = invalid
            assert move(*args) is None

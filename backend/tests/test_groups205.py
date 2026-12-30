import pytest

from tasks.native_finance.groups205 import assess


def _item(sku, group, profit, **fields):
    return dict(sku=sku, group=group, profit=profit, market="ozon", **fields)


def test_period_only_no_partial_totals():
    rows = [_item("1", "А", 99999), _item("2", "А", None, weekly_profit=[300]),
            _item("3", "Б", 400), _item("4", "Б", -501), _item("5", None, 200)]
    lines = assess(rows)
    assert len(lines) == 3 and lines == assess(rows[::-1])
    assert "«Б»" in lines[0] and "убыток" in lines[0] and "1,01 ₽" in lines[0]
    assert "SKU 2" in lines[1] and "Без группы" in lines[2]
    assert "999" not in "".join(lines)


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_rank_losses_then_profits(market):
    rows = [dict(_item(str(i), str(i), p), market=market)
            for i, p in enumerate([0, 100000, -500, -1200, 300])]
    lines = assess(rows)
    assert len(lines) == 3
    assert "12,00 ₽" in lines[0] and "5,00 ₽" in lines[1]
    assert "прибыль" in lines[2] and "1 000,00 ₽" in lines[2]


def test_zero_is_known_and_invalid_members_are_not_summed():
    row = _item("1", "А", 0)
    assert "0,00 ₽" in assess([row])[0]
    for other in (row, dict(row, sku="2", market="yandex"), dict(row, sku="2", profit=False)):
        assert "₽" not in "".join(assess([row, other]))


def _offer():
    return _item("42", "А", -15, extra=3, cost=30, price=110, offer=105,
                 fee_bps=1000, variable=4, storage=18)


def test_half_up_each_unit_storage_once_and_no_change_to_actual():
    # 105 - 11 - 30 - 4 = 60; 110 - 11 - 30 - 4 = 65.
    actual, scenario = assess([_offer()])
    assert "убыток" in actual and "0,15 ₽" in actual
    assert "1,80 ₽" in scenario and "1,77 ₽" in scenario and "0,03 ₽" in scenario
    assert "не гарантия" in scenario
    assert "−0,15 ₽" in assess([dict(_offer(), storage=0)])[1]


@pytest.mark.parametrize("bad", [{"extra": 0}, {"extra": True}, {"extra": -1},
                                 {"cost": None}, {"variable": -1}, {"fee_bps": 10000},
                                 {"storage": None}, {"price": None}, {"offer": 1.1}])
def test_no_speculative_scenario(bad):
    assert assess([dict(_offer(), **bad)]) == assess([_item("42", "А", -15)])

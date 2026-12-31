import pytest

from tasks.native_finance.allocation203 import assess


def sample(market="ozon"):
    return [
        dict(market=market, sku="812", date=day, start="2024-01-01", end="2024-01-07",
             warehouse=place, available=qty, reserved=8, incoming=None,
             sold=20, days=7, ref=f"{day} · {place}")
        for day, east, west in [("2024-01-02", 0, 9), ("2024-01-07", 2, 7)]
        for place, qty in [("Восток", east), ("Запад", west)]
    ]


@pytest.mark.parametrize("market", ["ozon", "yandex"])
def test_observed_gap_not_transfer_quantity(market):
    rows = sample(market)
    if market == "yandex":
        for row in rows:
            row.update(sold=None, days=None)
    rows[2].update(incoming=50, warehouse=" восток ")
    lines = assess(rows)
    assert lines == assess(rows[::-1] + rows)
    assert len(lines) == 2
    assert "SKU 812" in lines[0] and "Сначала проверьте «Восток»" in lines[0]
    assert "2 шт. максимум" in lines[0] and "7 шт. минимум" in lines[0]
    assert "срок поступления" in lines[1] and "спрос" in lines[1]
    assert "стоимость перемещения" in lines[1] and "шт." not in lines[1]


@pytest.mark.parametrize("change", [
    {"market": "yandex"}, {"available": None}, {"available": True},
    {"available": -1}, {"ref": " "}, {"warehouse": "Итого"},
    {"date": "2023-12-31"}, {"date": "2024-02-31"}, {"end": "2024-01-08"},
    {"sold": 21}, {"days": 0}, {"store": "other"},
])
def test_unreliable_link_or_quantity(change):
    rows = sample()
    rows[0].update(change)
    assert "Сверьте период" in assess(rows)[0]


def test_no_free_stock_proof_or_mixed_sku():
    assert "нужен подтверждённый" in assess(sample("wildberries"))[0]
    rows = sample()
    rows[0]["sku"] = "999"
    assert assess(rows) == []
    assert assess([]) == []


def test_missing_snapshot_and_conflicting_duplicates():
    rows = sample()
    assert "двух датах" in assess(rows[2:] * 2)[0]
    for incomplete in (rows[1:], rows[:2], rows + [dict(rows[0], available=1)]):
        assert "Сверьте период" in assess(incomplete)[0]


@pytest.mark.parametrize("last", [7, 8, 12])
def test_touching_overlapping_or_reversed_ranges(last):
    rows = sample()
    rows[2]["available"] = last
    assert "не подтверждён" in assess(rows)[0]


def test_third_warehouse_and_zero_everywhere():
    rows = sample()
    rows.extend([dict(r, warehouse="Север", available=15, ref="Север " + r["date"])
                 for r in rows[::2]])
    assert "Север" in assess(rows)[0]
    for row in rows:
        row["available"] = 0
    assert "не подтверждён" in assess(rows)[0]

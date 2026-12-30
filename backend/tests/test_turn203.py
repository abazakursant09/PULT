import pytest

from tasks.native_finance.turn203 import assess


def sample(market="ozon", sold=8):
    return [dict(sku="A", warehouse=wh, date=day, market=market,
                 start="2024-02-28", end="2024-03-01", available=qty,
                 reserved=50, incoming=100, sold=sold, days=3, ref=f"Лист 1, строка {i}")
            for i, (day, wh, qty) in enumerate([
                ("2024-02-28", "Юг", 1), ("2024-02-28", "Север", 2),
                ("2024-02-29", "Юг", 4), ("2024-02-29", "Север", 3),
                ("2024-03-01", "Юг", 2), ("2024-03-01", "Север", 4),
            ], 2)]


@pytest.mark.parametrize("market,label", [("ozon", "только доступный"), ("yandex", "только доступный"),
                                          ("wildberries", "отчётный остаток")])
def test_one_sales_total_and_unrounded_daily_mean(market, label):
    rows = sample(market)
    summary, result = assess(rows)
    assert "SKU A" in summary and label in summary and "5,33 шт." in summary
    assert "1,50" in result and "2,00 дн." in result
    assert assess(rows[::-1]) == [summary, result]


@pytest.mark.parametrize("changes", [
    {"sku": "B"}, {"market": "yandex"}, {"available": True}, {"available": -1},
    {"warehouse": "Центр"}, {"date": "2024-02-30"}, {"date": "2024-03-02"},
    {"start": "2024-02-27"}, {"end": "2024-03-02"},
])
def test_inconsistent_series(changes):
    rows = sample()
    rows[-1].update(changes)
    assert "средний запас" not in " ".join(assess(rows))


def test_gaps_and_duplicates():
    rows = sample()
    assert "2024-02-29" in assess(rows[:2] + rows[4:])[0]
    assert "2024-03-01" in assess(rows[:-2])[0]
    for extra in (rows[0], dict(rows[0], warehouse="  ЮГ ", available=9)):
        assert "Повтор" in assess(rows + [extra])[0]
    assert len(assess([])) == 1


@pytest.mark.parametrize("changes", [{"sold": None}, {"sold": 9}, {"sold": -1},
                                     {"sold": False}, {"days": None}, {"days": 2}])
def test_unconfirmed_rate(changes):
    rows = sample()
    rows[-1].update(changes)
    summary, hint = assess(rows)
    assert "5,33" in summary and "Оборотов" not in hint


def test_zero_denominators():
    assert "0,00" in assess(sample(sold=0))[1]
    assert "не определена" in assess(sample(sold=0))[1]
    assert "не определены" in assess([dict(r, available=0) for r in sample()])[1]

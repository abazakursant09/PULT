import pytest

from tasks.native_finance.options204 import assess


def sample(market="ozon"):
    return dict(sku="A", market=market, revenue=999999, stock=10, cost=30000,
                scenarios={name: dict(proceeds=120000, expenses=cost)
                           for name, cost in zip(("discount", "storage", "transfer", "removal"),
                                                 (20001, 20000, 30000, 120001))})


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_net_amounts_once(market):
    line, = assess([sample(market)])
    assert "Лучший результат — хранение" in line
    assert "хранение: 1 000,00 ₽" in line and "вывоз: -0,01 ₽" in line
    assert "преимущество перед вторым вариантом 0,01 ₽" in line


@pytest.mark.parametrize("bad", [None, False, 1.5, "12", -1])
def test_invalid_expense_blocks_choice(bad):
    item = sample()
    item["scenarios"]["removal"]["expenses"] = bad
    line, = assess([item])
    assert "вывоз — все расходы" in line and "Лучший" not in line


def test_partial_and_absent():
    item = sample()
    del item["scenarios"]["discount"]["proceeds"]
    del item["scenarios"]["transfer"]
    a, b = assess([item, dict(item, sku="B", scenarios=None)])
    assert "скидка — поступления" in a and "перемещение — поступления и все расходы" in a
    assert "SKU B" in b and "одинаковый объём" in b
    assert assess([]) == []


def test_tie_and_loss():
    item = sample()
    item["scenarios"] = {name: dict(proceeds=0, expenses=expense)
                         for name, expense in zip(("скидка", "хранение", "перемещение", "вывоз"),
                                                  (200, 201, 100, 100))}
    line, = assess([item])
    assert "Наименьший убыток — перемещение, вывоз (равноценны)" in line
    assert "преимущество" not in line
    item["scenarios"]["вывоз"]["expenses"] = 0
    assert "Лучший результат — вывоз" in assess([item])[0]


def test_ambiguous_alias():
    item = sample()
    item["scenarios"]["скидка"] = dict(proceeds=0, expenses=0)
    assert "скидка — оставьте один расчёт" in assess([item])[0]

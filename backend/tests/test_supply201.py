import pytest

from tasks.native_finance.supply201 import project
from tasks.native_finance.xlsx import read_xlsx
from test_economy12 import wb_case, ym_case
from test_owner_pulse import reports
from test_selfservice import read


def _check(market, files):
    preview = read(market, files)
    books = {raw: read_xlsx(raw) for raw in dict.fromkeys(files)}
    store = "910703" if market == "yandex" else "7100"
    return project(market, store, books, preview)


@pytest.mark.parametrize("market,make,sku", [
    ("wildberries", wb_case, "321"),
    ("yandex", ym_case, "test-sku"),
    ("ozon", lambda: reports("ozon")[0], "42"),
])
def test_stock_check_is_not_a_purchase_order(market, make, sku):
    files = make()
    result = _check(market, files)
    assert result["status"] == "ok", result
    assert result["refs"] and all(result["refs"])
    assert "не рассчитаны" in result["lines"][0]
    assert any(f"SKU {sku} " in line for line in result["lines"])
    assert _check(market, files + [files[-1]]) == result
    if market == "ozon":
        assert "доставка не доказывает выкуп" in result["lines"][1]
        assert "2026-08-01" in result["refs"][0]
    if market == "yandex":
        assert "Количество доступных единиц из сумм не определить" in result["lines"][1]
    if market == "wildberries":
        assert "расходы на хранение" in result["lines"][1]


def test_no_sku_or_supply_evidence():
    # Service-only statements, not inventory balances or receipts.
    result = _check("yandex", reports("yandex")[0])
    assert result["status"] == "hold"
    assert not result["refs"] and "SKU" in result["lines"][0]

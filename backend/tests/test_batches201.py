import pytest

from tasks.native_finance.batches201 import project
from tasks.native_finance.xlsx import read_xlsx
from test_economy12 import wb_case, ym_case
from test_native_finance_sku_fixtures import book
from test_owner_pulse import reports
from test_selfservice import read


def _case(market, files):
    preview = read(market, files)
    books = {raw: read_xlsx(raw) for raw in files}
    store = "910703" if market == "yandex" else "7100"
    return market, store, books, preview


@pytest.mark.parametrize("market,make,sku,total", [
    ("wildberries", wb_case, "321", "1885,00 ₽"),
    ("yandex", ym_case, "test-sku", "19,00 ₽"),
])
def test_restocks_do_not_infer_batch_from_sku(market, make, sku, total):
    args = _case(market, make())
    result = project(*args)
    assert result["status"] == "ok" and result["refs"]
    text = " ".join(result["lines"])
    assert "Доходность партии не рассчитана" in text
    assert "SKU " + sku in text and "Сверьте" in text
    assert "После этой логистики: " + total in text
    if market == "yandex":
        assert "на единицу" not in text
    else:
        assert "942,50 ₽" in text


@pytest.mark.parametrize("problem", ["period", "refs", "partial", "penny"])
def test_unconfirmed_delivery_cannot_fund_restock(problem):
    args = _case("wildberries", wb_case())
    logistics = args[-1]["skuLogistics"]
    row = logistics["rows"][0]
    if problem == "period":
        logistics["period"] = "2024-01"
    elif problem == "refs":
        row["refs"] = []
    elif problem == "partial":
        row["status"] = "partial"
    else:
        row["after"] = "1885,01 ₽"
    result = project(*args)
    assert result["status"] == "hold" and not result["refs"]


def _month(m, end, fee):
    # Standard journey.py month layout, no supplemental evidence fields.
    rows = [[f"Период: с 01.{m}.2026 по {end}.{m}.2026"], ["ID магазина", "7100"],
            ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
             "Сумма итого, руб.", "SKU", "Группа товаров", "Количество"]]
    for i in range(4):
        for j, (group, kind, value) in enumerate([
            ("Продажи", "Сумма реализации", 100 + i * 10),
            ("Услуги доставки", "Логистика", fee),
        ]):
            rows.append([m + str(i*2+j+1), f"2026-{m}-{3+i*7:02}", group, kind,
                         value, 42+i%2, ["Книги", "Игры"][i%2], 1])
    return book(rows)


def test_latest_ozon_period_not_sum_of_two_files():
    a, b = _month("09", "30", -18), _month("10", "31", -22)
    result = project(*_case("ozon", [b, a, b]))
    assert result == project(*_case("ozon", [a, b]))
    assert result["status"] == "ok"
    text = " ".join(result["lines"])
    assert all(v in text for v in ("SKU 42", "176,00 ₽", "20,00 %", "88,00 ₽",
                                    "Возвраты отдельно не подтверждены"))
    assert "2026-10" in result["refs"][0] and "реализация 4" in result["refs"][0]


def test_ozon_expenses_without_sales_are_not_a_batch():
    files, _ = reports("ozon")
    result = project(*_case("ozon", files))
    assert result["status"] == "hold" and "реализацией" in result["lines"][0]

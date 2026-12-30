"""Only native synthetic XLSX; no extension columns or manually supplied counts."""
import pytest

from test_economy12 import wb_case, ym_case
from test_native_finance_sku_fixtures import book
from test_owner_pulse import reports
from test_selfservice import read
from tasks.native_finance.demand201 import project
from tasks.native_finance.xlsx import read_xlsx


def _run(market, files):
    preview = read(market, files)
    books = {raw: read_xlsx(raw) for raw in dict.fromkeys(files)}
    return project(market, "910703" if market == "yandex" else "7100", books, preview)


def _month(month, end, qty, *, group="Продажи"):
    # Same native headers as journey.month; deliberately different service quantity.
    return book([
        [f"Период: с 01.{month}.2024 по {end}.{month}.2024"], ["ID магазина", "7100"],
        ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
         "Сумма итого, руб.", "SKU", "Группа товаров", "Количество"],
        [month+"1", f"2024-{month}-{end}", group, "Сумма реализации", 1240, 42, "Книги", qty],
        [month+"2", f"2024-{month}-04", "Услуги доставки", "Логистика", -20, 42, "Книги", 99],
    ])


def test_wb_sales_over_contiguous_weeks():
    files = wb_case()
    result = _run("wildberries", files)
    assert result["status"] == "ok", result
    assert "14 дн." in result["lines"][0]
    assert "SKU 321: продано 2 шт. → ориентир 1,00" in result["lines"][1]
    assert result["refs"] and "остаток" in result["lines"][-1]
    assert result == _run("wildberries", files[::-1] + files[:1])


def test_ozon_full_latest_month_not_order_count_or_shorter_window():
    files = [_month("06", "30", 5), _month("07", "31", 31)]
    result = _run("ozon", files)
    assert result["status"] == "ok", result
    assert "2024-08-01 — 2024-08-07" in result["lines"][0]
    assert "SKU 42: продано 31 шт. → ориентир 7,00" in result["lines"][1]
    assert any("Сезонность не оценена" in line for line in result["lines"])
    assert "стр. 4" in result["refs"][0]
    assert result == _run("ozon", files[::-1] + files[:1])


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_no_quantity_is_not_zero(market):
    files = ym_case() if market == "yandex" else reports(market)[0]
    result = _run(market, files)
    assert result["status"] == "hold" and result["lines"] and not result["refs"]


@pytest.mark.parametrize("qty,group", [(None, "Продажи"), (7, "Услуги доставки")])
def test_bad_sales_evidence(qty, group):
    files = [_month("06", "30", 5), _month("07", "31", qty, group=group)]
    assert _run("ozon", files)["status"] == "hold"

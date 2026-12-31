from copy import deepcopy

from tasks.native_finance.ozon326 import extract
from test_native_finance_sku_fixtures import book
from test_ozon326 import bulk_case
from test_selfservice import read


def _month(month, charges, units):
    rows = [
        [f"Период: с 01.{month}.2026 по 31.{month}.2026"], ["ID магазина", "7100"],
        ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
         "Сумма итого, руб.", "SKU", "Группа товаров", "Количество"],
        [month + "01", f"2026-{month}-01", "Продажи", "Сумма реализации", 500, 42, "Книги", units],
    ]
    for i, value in enumerate(charges, 2):
        rows.append([month + str(i), f"2026-{month}-{i:02}", "Услуги доставки",
                     "Логистика", -value, 42, "Книги", 1])
    return book(rows)


def _cost(view):
    card, = [c for c in extract(view) if c["title"] == "Прямые расходы Ozon"]
    return card


def test_repeat_and_replacement_over_normal_intake():
    a = _month("07", [10, 20], 17)
    b = _month("08", [20, 20, 20], 4)
    original = read("ozon", [a, b])
    assert extract(original) == extract(read("ozon", [b, a, b]))
    card = _cost(original)
    assert card["amount"] == 6000
    assert "Число списаний 2 → 3: эффект 15,00 ₽" in card["detail"]
    assert "Средняя стоимость 15,00 ₽ → 20,00 ₽: эффект 15,00 ₽" in card["detail"]
    replacement = read("ozon", [a, _month("08", [12], 25)])
    changed = _cost(replacement)
    assert changed["amount"] == 1200
    assert "Число списаний 2 → 1: эффект −15,00 ₽" in changed["detail"]
    assert "Средняя стоимость 15,00 ₽ → 12,00 ₽: эффект −3,00 ₽" in changed["detail"]
    assert _cost(original) == card


def test_source_conflicts_block_calculation():
    view = read("ozon", [_month("07", [10], 5), _month("08", [11], 5)])
    for duplicate in (True, False):
        changed = deepcopy(view)
        lines = changed["comparison"]["reference388"][1]["result"]
        if duplicate:
            lines.append(lines[-1].copy())
        else:
            lines[-1][4] -= 1
        assert all(c["status"] == "hold" for c in extract(changed))


def test_bulk_tail_and_missing_proof():
    files, periods = bulk_case()
    view = read("ozon", files, periods)
    cards = extract(view)
    assert len(cards) == 601
    assert any(c["sku"] == "100150" and "Число списаний 1 → 1" in c["detail"]
               and "эффект 20,00 ₽" in c["detail"] for c in cards)
    view["comparison"].pop("reference388")
    assert any("нужны строки" in c["detail"] for c in extract(view))


def test_sales_quantity_does_not_replace_missing_logistics():
    view = read("ozon", [_month("07", [], 80), _month("08", [30], 1)])
    assert "Выкупы их не заменяют" in _cost(view)["detail"]

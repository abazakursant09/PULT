from tasks.native_finance.ozon218 import extract
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book


def _sample(rows, total):
    return book([
        ["Период: с 01.05.2026 по 31.05.2026"], ["ID магазина", "7100"],
        ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
         "Сумма итого, руб.", "SKU"],
        *[["17", "2026-05-01", *row] for row in rows],
        ["Итого", None, None, None, total],
    ])


def sample218():
    return [_sample([
        ["Продажи", "Выручка", 100, "001"],
        ["Удержания", "Удержание", -3, "001"],
        ["Компенсации", "Компенсация", 6.25, "001"],
        ["Компенсации", "Сторно компенсации", -1.05, "001"],
        ["Услуги FBO", "Хранение", -2, None],
    ], 100.20)]


def test_direct_extraction_without_inferred_links():
    books = {raw: read_xlsx(raw) for raw in sample218()}
    rows = extract(books, {"intake": {"market": "ozon"}}, "7100")
    assert [(r["kind"], r["amount"]) for r in rows] == [
        ("review", 300), ("payment", 625), ("reversal", 105), ("review", 200)]
    assert rows[1] == dict(kind="payment", amount=625, id=None, case=None, sku="001",
                           parent=None, label="Компенсация",
                           ref="Начисления Ozon · файл 1, лист 1, строка 6")
    assert all(r["id"] is r["case"] is r["parent"] is None for r in rows)
    assert rows[-1]["sku"] is None
    assert extract(books, {}, "7101") == []
    assert extract(books, {"intake": {"market": "yandex"}}, "7100") == []


def test_uncertain_signs_are_not_losses_or_payments():
    rows = [["Компенсации", "Компенсация", -1, "42"],
            ["Компенсации", "Сторно компенсации", 2, "42"],
            ["Удержания", "Сторно удержания", 3, "42"],
            ["Компенсации", "Компенсация", 0, "42"]]
    raw = _sample(rows, 4)
    clues = extract({raw: read_xlsx(raw)}, {}, "7100")
    assert [(r["kind"], r["amount"]) for r in clues] == [
        ("review", 100), ("review", 200), ("review", 300)]
    bad = _sample(rows, 5)
    assert extract({bad: read_xlsx(bad)}, {}, "7100") == []

from tasks.native_finance.ym220 import extract
from test_native_finance_sku_fixtures import book
from test_selfservice import read
from test_ym219 import sample219


def _movement(*rows):
    return book([
        ["Движение товара", "Синтетический пример: оприходованные возвраты"],
        ["ID магазинов", "Номер заказа", "Ваш SKU", "Номер возврата",
         "Возврат или невыкуп", "Количество, шт."],
        *rows,
    ])


def sample(store, order, sku) -> bytes:
    return _movement([store, order, sku, "901", "Возврат", 1])


def test_join_financial_return():
    files = sample219()
    row, = read("yandex", files, shop="910703")["returns219"]
    raw = sample("910703", row["order"], row["sku"])
    assert extract(raw, "910703") == [
        dict(order="703", sku="test-sku", kind="stock", value=1, id="901",
             ref="Лист 1, строка 3"),
    ]
    assert extract(raw, "910704") == []
    assert extract(files[2], "910703") is None


def test_unconfirmed_movements():
    prefix = ["910703", "703", "test-sku", "901"]
    good = [*prefix, "Возврат", 1]
    for kind, qty in [("Невыкуп", 1), ("Возврат", 0), ("Возврат", "1.5"),
                      ("Возврат платежа покупателя", 1)]:
        assert extract(_movement([*prefix, kind, qty]), "910703") == []
    assert extract(_movement(good, good), "910703") == []
    assert extract(book([["Движение товара"], good]), "910703") == []
    assert extract(book([["Хранение невыкупов и возвратов"], good]), "910703") is None

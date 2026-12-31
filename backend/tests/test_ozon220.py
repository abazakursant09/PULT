from tasks.native_finance.ozon220 import extract
from test_native_finance_sku_fixtures import book
from test_ozon219 import sample219
from test_selfservice import read


def _register(store, *rows):
    return book([["Ozon · синтетический реестр оприходованных возвратов"],
                 ["ID магазина", store],
                 ["Номер отправления", "SKU", "ID возврата", "Количество"],
                 *rows])


def sample(store, order, sku) -> bytes:
    return _register(store, [order, sku, "SYNTH-RETURN-220", 1])


def test_join_admitted_financial_row():
    row, = read("ozon", sample219(), shop="7100")["returns219"]
    raw = sample("7100", row["order"], row["sku"])
    assert extract(raw, "7100") == [
        dict(order="SYNTH-9061", sku="86205", kind="stock", value=1,
             id="SYNTH-RETURN-220", ref="Лист 1, строка 4")]
    assert extract(raw, "7101") == []
    assert extract(raw, "") == []


def test_no_stock_from_financial_or_unrecognised_books():
    for raw in sample219() + [b"bad", book([["SKU", "Количество"], ["001", 1]])]:
        assert extract(raw, "7100") is None


def test_reject_partial_or_duplicate_register():
    row = ["0009", "001", "R1", 1]
    raw = _register("7100", row)
    event, = extract(raw, "7100")
    assert (event["order"], event["sku"]) == ("0009", "001")
    for invalid in (row, ["0009", "001", "R1", 2], [None, "001", "R2", 1],
                    ["0009", None, "R2", 1], ["0009", "001", None, 1]):
        assert extract(_register("7100", row, invalid), "7100") == []
    for qty in (0, -1, 1.5, "1", None):
        assert extract(_register("7100", ["0009", "001", "R1", qty]), "7100") == []

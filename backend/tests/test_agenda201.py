import pytest

from tasks.native_finance.agenda201 import project
from tasks.native_finance.xlsx import read_xlsx
from test_selfservice import read
from test_economy12 import wb_case, ym_case
from test_owner_pulse import reports


def accepted(market, files):
    books = {raw: read_xlsx(raw) for raw in files}
    store = "910703" if market == "yandex" else "7100"
    return market, store, books, read(market, files)


@pytest.mark.parametrize("market,case,sku", [
    ("wildberries", wb_case, "321"), ("yandex", ym_case, "test-sku"),
])
def test_native_sku(market, case, sku):
    args = accepted(market, case())
    preview = args[-1]
    preview.pop('signals', None)  # isolate the SKU fallback without the other five checks
    result = project(*args)
    assert result["status"] == "ok"
    row = preview["skuLogistics"]["rows"][0]
    assert result["refs"] == list(dict.fromkeys(row["refs"]))
    assert any(sku in line and row["action"] in line for line in result["lines"])
    if market == "wildberries":
        assert "Прибыль не подтверждена" in result["lines"][0]


def test_ozon_no_special_headers():
    files, _ = reports("ozon")
    args = accepted("ozon", files)
    result = project(*args)
    assert result["status"] == "ok" and result["refs"]
    assert "Сверьте" in result["lines"][0]


def test_signal_order_duplicates_and_missing_evidence():
    market, store, books, view = accepted("yandex", ym_case())
    row = view["skuLogistics"]["rows"][0]
    refs = row["refs"]
    fact = dict(status="ok", lines=[row["action"]], refs=refs)
    signals = {
        "supply": dict(fact, lines=["Партия 2 шт."]),
        "demand": dict(fact, lines=["Нет источника"], refs=[]),
        "batches": fact,
        "shortage": dict(fact, lines=["Остаток 1 шт."]),
        "native": fact,
    }
    result = project(market, store, books, dict(view, signals=signals))
    assert result["refs"] == list(dict.fromkeys(refs))
    assert len(result["lines"]) == 3
    assert "Остаток" in result["lines"][1] and "Партия" in result["lines"][2]
    assert result == project(market, store, books, dict(view, signals=dict(reversed(signals.items()))))
    signals = {"demand": signals["demand"], "native": dict(fact, status="hold", lines=["Сверьте период"])}
    assert project(market, store, books, dict(signals=signals)) == dict(
        status="hold", lines=["Сверьте период"], refs=[])

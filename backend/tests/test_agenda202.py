from tasks.native_finance.agenda201 import project
from test_agenda201 import accepted
from test_economy12 import ym_case


def test_sku_headline_keeps_charge_not_detail():
    market, store, books, view = accepted("yandex", ym_case())
    row = view["skuLogistics"]["rows"][0]
    result = project(market, store, books, dict(skuLogistics=view["skuLogistics"]))
    first, detail = result["lines"]
    assert row["sku"] in first and row["drag"] in first
    assert row["action"] not in first and row["action"] in detail
    assert len(first) < 110


def test_current_amount_not_difference():
    market, store, books, view = accepted("yandex", ym_case())
    refs = view["skuLogistics"]["rows"][0]["refs"]
    total = dict(label="Доставка", before="20,00 ₽", after="31,01 ₽", refs=refs)
    result = project(market, store, books, dict(logisticsGrowth=dict(total=total)))
    assert result["lines"] == ["1. Сверьте тариф и число доставок · текущий период · 31,01 ₽"]


def test_first_signal_does_not_repeat_calculation_or_choose_between_amounts():
    market, store, books, view = accepted("yandex", ym_case())
    refs = view["skuLogistics"]["rows"][0]["refs"]
    signal = dict(status="ok", refs=refs, lines=["Расход 1 234,56 ₽", "Подробный расчёт"])
    data = dict(signals=dict(native=signal))
    first = project(market, store, books, data)["lines"][0]
    assert first.endswith("1 234,56 ₽") and "Подробный" not in first
    signal["lines"].append("Прогноз 25 ₽")
    assert "₽" not in project(market, store, books, data)["lines"][0]

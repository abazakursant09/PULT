from tasks.native_finance.ozon220 import extract
from test_native_finance_sku_fixtures import book


HEAD = ["Номер отправления", "Дата статуса", "Дата возврата или отмены",
        "SKU", "Количество товаров", "Статус"]
ROW = ["SYNTH-9061", "01.12.2026", "30.11.2026", "86205", 1, "Готов к получению"]
SHOP = ["ID магазина", "7100"]


def test_tracking_dates_are_not_arrival_or_deadline():
    event, = extract(book([SHOP, HEAD, ROW]), "7100")
    assert event == dict(kind="tracking", order="SYNTH-9061", sku="86205", value=1,
                         ref="Лист 1, строка 3 · готов к получению · 1 шт. · "
                             "возврат или отмена: 2026-11-30, статус: 2026-12-01")
    later = [ROW[0], "02.12.2026", *ROW[2:]]
    for other in (ROW, later, ROW[:4] + [2, ROW[-1]]):
        assert extract(book([SHOP, HEAD, ROW, other]), "7100") == []


def test_invalid_lifecycle_and_mixed_sources():
    for col, value in [(1, "29.11.2026"), (2, "31.11.2026"), (1, None),
                       (4, 0), (4, 1.5), (5, " ")]:
        row = ROW.copy()
        row[col] = value
        assert extract(book([SHOP, HEAD, row]), "7100") == []
    for field in ("SKU", "Статус возврата", "Ozon SKU ID"):
        assert extract(book([SHOP, HEAD + [field], ROW]), "7100") == []
    typed = [SHOP, HEAD + ["Тип возврата"], ROW + ["Клиентский возврат"]]
    assert extract(book(typed), "7100")[0]["kind"] == "tracking"
    assert extract(book(typed + [ROW + [None]]), "7100") == []
    assert extract(book(typed, typed), "7100") == []
    assert extract(book(typed), "7111") == []
    assert extract(book([HEAD, ROW]), "7100") == []

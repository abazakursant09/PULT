from decimal import Decimal

from tasks.native_finance.wb215 import evidence
from tasks.native_finance.xlsx import Sheet


HEADER = {
    1: "Тип документа", 2: "Обоснование для оплаты",
    3: "К перечислению Продавцу за реализованный товар",
    4: "Код номенклатуры", 5: "Дата продажи", 6: "Количество",
    7: "Номер отчёта", 8: "Srid", 9: "Платная приёмка",
    10: "Услуги по доставке товара покупателю", 11: "Дата начисления логистики",
}
SALE = {1: "Продажа", 2: "Продажа", 3: "100", 4: Decimal("123"),
        5: "29.02.2024", 6: Decimal("2"), 7: "987", 8: "order-1"}
PREVIEW = {
    "intake": {"market": "wildberries"},
    "skuBasis": {"period": "2024-02-26/2024-03-03", "rows": [
        {"sku": "123", "retainedUnits": 2, "refs": ["WB № 987, строки 8"]},
    ]},
    "itemAudit": {"items": [{"sku": "123", "fees": {"Хранение": 10}}]},
}


def books(*rows):
    return {"synthetic": [Sheet(((7, HEADER), *enumerate(rows, 8)))]}


def test_sale_and_paid_acceptance_are_not_stock_movements():
    acceptance = {2: "Платная приёмка", 4: "123", 5: "2024-02-28", 6: "3", 9: "17"}
    assert evidence(books(SALE, acceptance), PREVIEW) == [
        dict(kind="sale", sku="123", batch=None, day="2024-02-29", qty=2,
             ref="Файл 1, лист 1, строка 8"),
        dict(kind="fee", sku="123", batch=None, day=None, qty=None,
             ref="Файл 1, лист 1, строка 9"),
    ]


def test_only_explicit_logistics_date_and_no_inferred_quantity():
    delivery = {2: "Логистика", 5: "2024-02-28", 6: "4", 10: "12", 11: "2024-03-01"}
    returned = {1: "Возврат", 2: "Возврат", 3: "100", 4: "123", 9: "0"}
    assert evidence(books(delivery, returned), {}) == [
        dict(kind="fee", sku=None, batch=None, day="2024-03-01", qty=None,
             ref="Файл 1, лист 1, строка 8"),
    ]


def test_unusable_optional_fields_stay_unknown():
    assert evidence(books({**SALE, 5: "2024-02-30", 6: "1.5"}), {}) == [
        dict(kind="sale", sku="123", batch=None, day=None, qty=None,
             ref="Файл 1, лист 1, строка 8"),
    ]


def test_preview_fallback_does_not_turn_period_into_day():
    assert evidence({"synthetic": [Sheet(())]}, PREVIEW) == [
        dict(kind="sale", sku="123", batch=None, day=None, qty=2, ref="WB № 987, строки 8"),
        dict(kind="fee", sku="123", batch=None, day=None, qty=None, ref=None),
    ]
    assert evidence({}, PREVIEW) == []
    assert evidence(books(SALE), {"intake": {"market": "ozon"}}) == []

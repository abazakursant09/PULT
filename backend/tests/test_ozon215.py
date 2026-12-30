from decimal import Decimal as D

from tasks.native_finance.ozon215 import evidence
from tasks.native_finance.xlsx import Sheet


BOOKS = {"sample": [Sheet((
    (1, dict(enumerate(("ID начисления", "Дата начисления", "Группа услуг",
                        "Тип начисления", "SKU", "Количество", "Сумма итого, руб.")))),
    (2, dict(enumerate(("007", "28.02.2024", "Продажи", "Выручка", "001", D(2), D(90))))),
    (3, dict(enumerate(("007", "29.02.2024", "Услуги FBO", "Кросс-докинг", "001", D(7), D(-5))))),
    (4, {0: "Итого", 6: D(85)}),
))]}


def test_accrual_id_is_not_batch_and_billed_units_are_not_received_units():
    sale, fee = evidence(BOOKS, {})
    assert sale == dict(batch=None, sku="001", day="2024-02-28", qty=2,
                        ref="Начисления Ozon · файл 1, лист 1, строка 2", kind="sale")
    assert fee == dict(batch=None, sku="001", day="2024-02-29", qty=None,
                       ref="Начисления Ozon · файл 1, лист 1, строка 3", kind="fee")


def test_preview_offsets_and_no_double_count():
    doc = dict(month="2024-02-28", days=3, result=[
        [1, "Сумма реализации", "001", 2, 9000, 2, "007", "item"],
        [3, "Хранение", "", 0, -500, 3],
        [3, "Логистика", "001", 0, 500, 4],
        [3, "Возврат выручки", "001", 0, -9000, 5],
    ])
    sale, fee = evidence(BOOKS, {"comparison": {"reference388": [doc]}})
    assert sale == dict(batch=None, sku="001", day="2024-02-28", qty=2,
                        ref="Начисления Ozon с 2024-02-28 · строка 2", kind="sale")
    assert fee == dict(batch=None, sku=None, day="2024-03-01", qty=None,
                       ref="Начисления Ozon с 2024-02-28 · строка 3", kind="fee")


def test_monthly_basis_does_not_supply_a_day():
    item = dict(sku="001", retainedUnits=3, refs=["monthly:4", "orders:2"])
    preview = dict(skuBasis=dict(period="2024-02", rows=[item]))
    assert evidence({"sample": []}, preview) == [
        dict(batch=None, sku="001", day=None, qty=3, ref="monthly:4; orders:2", kind="sale")]
    assert evidence({}, preview) == []
    assert evidence(BOOKS, dict(preview, intake={"market": "yandex"})) == []

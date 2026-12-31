from tasks.native_finance.xlsx import Sheet, read_xlsx
from tasks.native_finance.ym215 import evidence
from test_economy12 import ym_case
from test_selfservice import read


def _sheet(*rows):
    return Sheet(tuple((n, dict(enumerate(row, 1))) for n, row in enumerate(rows, 1)))


def test_unnamed_services_are_not_completed_movements():
    header = ["ID магазинов", "Дата формирования акта", "Стоимость услуги",
              "Дата оказания услуги", "Номер поставки на Маркете"]
    acceptance = _sheet(header + ["Этап"],
                        ["910703", "31.05.2026", "10", None, "0007", "Приёмка"],
                        ["Итого", None, "10"])
    surplus = _sheet(header + ["Тип начисления", "Ваш SKU"],
                     ["910703", "31.05.2026", "5", "02.05.2026", "0008", "Излишки", "001"])
    assert evidence({b"services": (acceptance, surplus)}, {}) == [
        dict(batch="0007", sku=None, day=None, qty=None,
             ref="Файл 1, лист 1, строка 2", kind="fee"),
        dict(batch="0008", sku="001", day="2026-05-02", qty=None,
             ref="Файл 1, лист 2, строка 2", kind="fee"),
    ]


def test_credits_only_from_corroborated_payment_rows():
    files = ym_case()
    books = {raw: read_xlsx(raw) for raw in files}
    preview = read("yandex", files)
    rows = evidence(books, preview)
    sales = [row for row in rows if row["kind"] == "sale"]
    assert len(sales) == 1
    sale, = sales
    assert sale["sku"] == "test-sku" and sale["day"].startswith("2026-05-")
    assert sale["ref"] in preview["skuBasis"]["rows"][0]["refs"]
    assert any(row["kind"] == "fee" and row["sku"] == sale["sku"] for row in rows)
    assert all(row["batch"] is None and row["qty"] is None for row in rows)
    assert all(row["kind"] == "fee" for row in evidence(books, {}))
    assert evidence(books, {"intake": {"market": "ozon"}}) == []

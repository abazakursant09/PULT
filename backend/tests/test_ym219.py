from tasks.native_finance.xlsx import read_xlsx
from tasks.native_finance.ym219 import extract
from test_native_finance_sku_basis_ym import STORE, RETURN, _event, _pay
from test_selfservice import read
from test_standalone10 import linked_ym


def sample219():
    files = linked_ym()
    files[2] = _pay([
        _event("555", 89, "703", "test-sku", "803"),
        _event("556", "-2.35", "703", "test-sku", "803", kind="Возврат", source=RETURN),
    ], "86.65")
    return files


def _books(files):
    return {raw: read_xlsx(raw) for raw in files}


def test_sample_admission_and_physical_ref():
    files = sample219()
    preview = read("yandex", files, shop="910703")
    assert preview["intake"]["periods"]
    row, = extract(_books(files), preview, STORE)
    assert row == dict(ref="Файл 3, лист 1, строка 6", sku="test-sku", order="703",
                       id="556", qty=None, amount=235, forward=None, reverse=None,
                       label="Отчёт «О платежах»: возврат платежа покупателя")


def test_distinct_partial_refunds_not_fees_or_promo_reversals():
    first = _event("a", 2, kind="Удержание", source=RETURN)
    raw = _pay([first, first, _event("b", -2, kind="Возврат", source=RETURN),
                _event("c", 1, kind="Возврат", source="Возврат компенсации за скидку"),
                _event("d", 3, kind="Удержание", source="Оплата услуг Маркета")], -8)
    rows = extract(_books([raw]), {}, STORE)
    assert [(r["id"], r["amount"], r["ref"]) for r in rows] == [
        ("a", 200, "Файл 1, лист 1, строка 5"),
        ("b", 200, "Файл 1, лист 1, строка 7"),
    ]


def test_uncertain_id_and_scope():
    raw = _pay([_event("a,b", 1, None, None, kind="Возврат", source=RETURN)], -1)
    books = _books([raw])
    row, = extract(books, {}, STORE)
    assert row["id"] is row["amount"] is row["sku"] is row["order"] is None
    assert extract(books, {}, "42") == []
    assert extract(books, {"intake": {"market": "ozon"}}, STORE) == []

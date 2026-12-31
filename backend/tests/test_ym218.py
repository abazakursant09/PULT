from tasks.native_finance.xlsx import read_xlsx
from tasks.native_finance.ym218 import extract
from test_native_finance_sku_basis_ym import STORE, _event, _pay
from test_native_finance_sku_charges import ym_services


def sample218():
    return [_pay([
        _event("d1", "1.53", source="Компенсация за скидку"),
        _event("d2", "-0.17", kind="Возврат", source="Возврат компенсации за скидку"),
        _event("fee", "0.36", kind="Удержание", source="Оплата услуг Маркета"),
    ], "1.00")]


def _books(files):
    return {raw: read_xlsx(raw) for raw in files}


def test_no_claim_or_parent_from_shared_order_sku_and_bank():
    rows = extract(_books(sample218()), {"intake": {"market": "yandex"}}, STORE)
    assert [(r["kind"], r["amount"], r["id"]) for r in rows] == [
        ("payment", 153, "d1"), ("reversal", 17, "d2"), ("review", 36, "fee")]
    for line, row in enumerate(rows, 5):
        assert set(row) == {"kind", "amount", "id", "case", "sku", "parent", "ref", "label"}
        assert type(row["amount"]) is int and row["label"]
        assert row["sku"] == "alpha" and row["case"] is row["parent"] is None
        assert row["ref"] == f"Файл 1, лист 1, строка {line}"


def test_buyer_refund_zero_and_duplicate_are_not_extra_clues():
    debit = _event("unknown", "2", sku=None, kind="Удержание",
                   source="Компенсация расходов покупателя при возврате брака")
    raw = _pay([_event("p", "5"), _event("r", "1", kind="Возврат",
                                         source="Возврат платежа покупателя"),
                _event("z", "0", source="Компенсация за скидку"), debit, debit], "2")
    row, = extract(_books([raw]), {}, STORE)
    assert row["kind"] == "review" and row["amount"] == 200
    assert row["sku"] is row["id"] is None


def test_service_correction_is_review_not_compensation_reversal():
    raw = ym_services("2026-05", "2026-05-03", [("Доставка", -10, "701", "alpha")])
    row, = extract(_books([raw]), {}, STORE)
    assert row["kind"] == "review" and row["amount"] == 1000
    assert row["id"] is None and row["sku"] == "alpha"


def test_market_and_store_scope():
    books = _books(sample218())
    assert extract(books, {}, "42") == []
    assert extract(books, {"intake": {"market": "ozon"}}, STORE) == []

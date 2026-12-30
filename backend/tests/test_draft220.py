import pytest

from tasks.native_finance.draft220 import draft


ROW = dict(status="open", market="ozon", order="ORD-7", sku="SKU-2",
           ref="Файл 1, лист 2, строка 3", refs=["Акт 4", "Платёж 5", "Акт 4"],
           missing=2, outstanding=1205, amount=998877, reason="внутренняя пометка")


def test_open_uses_only_reconciliation_balance_and_public_references():
    text = draft(ROW)
    for value in ("Ozon", "ORD-7", "SKU-2", ROW["ref"], "Платёж 5", "2 шт.", "12,05 руб."):
        assert value in text
    assert text.count("Акт 4") == 1
    assert "998877" not in text and ROW["reason"] not in text


def test_hold_requests_verification_without_claiming_a_loss():
    text = draft(dict(ROW, status="hold"))
    assert "сверить" in text and "ORD-7" in text and "Акт 4" in text
    assert "12,05" not in text and "2 шт." not in text


def test_sparse_project_row_without_market():
    text = draft(dict(status="hold", ref="Строка 9", refs=[], sku=None, order=None))
    assert "Строка 9" in text and "None" not in text


@pytest.mark.parametrize("status", ["closed", "review", "pending", None, ""])
def test_no_draft_for_other_statuses(status):
    assert draft(dict(ROW, status=status)) == ""

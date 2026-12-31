import pytest

from tasks.native_finance.policy215 import policy


def clue(kind, **changes):
    row = dict(kind=kind, batch="B", sku="S", day="2026-01-02", qty=2, ref="R")
    return {**row, **changes}


@pytest.mark.parametrize("market, name", [
    ("wildberries", "Wildberries"), ("ozon", "Ozon"), ("yandex", "Яндекс Маркет"),
])
def test_transfer_is_not_receipt_or_causal_proof(market, name):
    text = policy(market, [clue("transfer"), clue("sale")])
    assert name in text and "перемещение" in text and "продажа" in text
    assert "акт перемещения" in text and "акт приёмки" in text
    assert "нельзя установить причину" in text


def test_missing_receipt_details_are_not_borrowed_from_other_rows():
    rows = [clue("receipt"), clue("receipt", batch=None, sku=None, day=None,
                                 qty=None, ref=None)]
    text = policy("ozon", rows)
    for label in ("партия", "артикул", "дата", "количество", "ссылка на документ", "акт приёмки"):
        assert label in text
    assert "Записи о приёмке нет" not in text


def test_fee_and_sale_require_different_documents():
    text = policy("yandex", [clue("fee", ref=None), clue("sale")])
    assert "детализация удержания" in text and "отчёт о продажах" in text
    assert "ссылка на документ" in text


def test_empty_and_unknown_clues():
    assert "нет записей" in policy("wildberries", [])
    assert "первичный документ" in policy("ozon", [clue(None)])


def test_unknown_market():
    with pytest.raises(ValueError):
        policy("other", [])

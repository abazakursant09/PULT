from decimal import Decimal

import pytest

from tasks.native_finance.ad_508 import advertising


def row(label, value, line):
    return label, "sku-1", Decimal(value), line, "2026-01-02"


def test_unlinked_sales_cannot_change_advertising_or_supply_evidence():
    click = row("Оплата за клик", "-12.34", 2)
    credit = row("Оплата за клик", "2.33", 3)
    sale = row("Сумма реализации", "12.34", 4)
    result = advertising([click, sale], [sale, click, credit, sale])
    assert result == advertising([click], [click, credit])
    assert result["refs"] == [[2], [2, 3]]
    assert (result["before"], result["spend"]) == ("1234", "1001")
    assert [r[0] for r in result["rows"]] == [
        "За клик, ₽", "За заказ, ₽", "Списано, ₽", "Зачислено, ₽", "Чистый расход, ₽",
    ]
    assert "окупаемость не рассчитаны" in result["check"]


def test_no_ad_evidence_is_not_zero_and_credit_is_not_profit():
    result = advertising([row("Сумма реализации", "100", 1)], [row("Реклама", "0.01", 2)])
    assert result["before"] is None and result["spend"] == "-1"
    assert result["refs"] == [[], [2]]
    assert result["rows"][-1] == ["Чистый расход, ₽", "—", "−0,01"]
    assert "Не хватает" in result["lead"]


def test_zero_balance_and_fractional_kopecks():
    result = advertising([], [row("Реклама", "-3", 1), row("Реклама", "3", 2)])
    assert result["spend"] == "0"
    with pytest.raises(ValueError, match="Доли копейки"):
        advertising([], [row("Реклама", "-0.001", 3)])

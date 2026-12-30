from tasks.native_finance.queue221 import queue


def test_status_then_valid_due_then_known_amount_without_mutating_input():
    rows = [
        dict(status="closed", due="2025-01-01"),
        dict(status="review", outstanding=9999),
        dict(status="open", due="2026-02-29", outstanding=800),
        dict(status="open", due="2026-03-03", outstanding=None),
        dict(status="open", due="2026-03-03", outstanding=0),
        dict(status="open", due="2026-03-03", outstanding=500),
        dict(status="open", due="2026-03-02", outstanding=1),
        dict(status="hold"),
        dict(status="open", outstanding=900),
        dict(status="open", due="20260101", outstanding=True),
    ]
    items = [dict(row, order=str(i), sku="A") for i, row in enumerate(rows)]
    result = queue(items)
    assert [int(r["order"]) for r in result] == [7, 6, 5, 4, 3, 8, 2, 9, 1, 0]
    assert all("firstCheck" not in r for r in items)
    assert "due" not in result[0]
    assert all(r["firstCheck"] for r in result)


def test_first_check_matches_evidence_gap_and_ties_are_stable():
    rows = [
        dict(status="hold", reason="Возможный повтор или конфликт."),
        dict(status="hold", reason="Неизвестна себестоимость"),
        dict(status="hold", reason="Сторно превышает исходную выплату"),
        dict(status="open", order="1", sku="A", outstanding=100),
        dict(status="review", order=None, sku="A"),
        dict(status="review", order="2", sku="A", refs=[]),
        dict(status="review", order="3", sku="A", refs=["Акт 1"]),
    ]
    checks = [r["firstCheck"] for r in queue(rows)]
    for action, word in zip(checks, ["дубли", "себестоимость", "сторно", "остаток",
                                     "номер заказа", "акт складской", "реестром компенсаций"]):
        assert word in action
    assert queue([]) == []

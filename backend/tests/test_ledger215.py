import pytest

from tasks.native_finance.ledger215 import ledger


BASE = dict(sku="S1", batch="B1", start="2026-01-01", deadline="2026-01-02",
            end="2026-01-03", decision="move")
OK = dict(BASE, status="ok", forecast=100, net=-20, variance=-120)


def test_allowlist_and_independent_summaries():
    row = dict(OK, drivers={"ref": "private"}, rating={"hits": 1}, reason="internal")
    other = dict(OK, sku="S2", decision="fast")
    result = ledger([row, dict(row), other])
    assert result == [OK, other]
    result[0]["net"] = 0
    assert row["net"] == -20


@pytest.mark.parametrize("status", ["hold", "pending"])
def test_redacts_all_money_and_details(status):
    expected = dict(BASE, status=status)
    assert ledger([dict(expected, forecast=100)]) == [expected]
    assert ledger([dict(OK, status=status, reason="private")]) == [expected]


@pytest.mark.parametrize("change", [
    {"sku": ""}, {"batch": " B2"}, {"sku": 1}, {"decision": "other"},
    {"status": "unknown"}, {"end": "2026-02-29"}, {"start": "20260101"},
    {"deadline": "2025-12-31"}, {"deadline": "2026-01-04"},
    {"forecast": 0, "variance": -20}, {"forecast": True}, {"net": -20.0},
    {"variance": "-120"}, {"variance": 120}, {"status": "pending", "forecast": False},
])
def test_invalid_row_refuses_entire_history(change):
    assert ledger([OK, {**OK, "batch": "B2", **change}]) == []


def test_missing_fields_and_malformed_rows():
    for field in OK:
        assert ledger([{k: v for k, v in OK.items() if k != field}]) == []
    assert ledger([OK, None]) == []
    assert ledger(None) == []


def test_conflicting_duplicates_including_redacted_amounts():
    assert ledger([OK, dict(OK, net=100, variance=0)]) == []
    assert ledger([OK, dict(OK, status="hold")]) == []
    held = dict(BASE, status="hold", forecast=100)
    assert ledger([held, dict(held, forecast=101)]) == []

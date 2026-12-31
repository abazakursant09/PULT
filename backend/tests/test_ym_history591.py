"""Synthetic Market XLSX -> saved summary -> seller dashboard, without card fixtures."""
import pytest

from tasks.native_finance.native_intake import build_configured_intake_preview
from tasks.native_finance.owner_pulse import overview
from tasks.native_finance.summary_history import history
from test_history203 import financial
from test_ym73 import _case, full73


def _roundtrip(tmp_path, files):
    path = str(tmp_path / "ym591.sqlite")
    owner, store, market, external = "owner591", "shop591", "yandex", "910703"
    identity = (owner, store, market, external)
    shops = [(store, "Synthetic", market, external)]
    view = build_configured_intake_preview(market, external, files, "auto", reviewed_path=None)
    assert all(doc["status"] == "accepted" for doc in view["documentReview"]["documents"])
    history(path, identity, view, files)
    history(path, identity, view, files)
    shop, = overview(path, shops, owner)
    assert shop["count"] == 1
    assert shop["periods"] == view["intake"]["periods"]
    period = shop["periods"][-1]
    item, = shop["items66"]
    current, = [r for r in shop["native81"] if r["period"] == period]
    assert item["period"] == period == "2026-05-01/2026-05-31"
    assert item["sku"] == current["sku"] == "test-sku"
    assert item["refs"] and current["refs"]
    # Payout + compensation - reversal - delivery - placement. No second sale.
    assert current["net"] == item["amount"] == 8900 + 400 - 100 - 7000 - 500
    return shop, item


def test_reconciled_ym_survives_history(tmp_path):
    shop, item = _roundtrip(tmp_path, full73())
    assert item["complete"] and not item["missing"] and not item.get("hasReturns")
    assert (item["qty"], item["sales"]) == (2, 9200)
    assert any("По заказам" in ref for ref in item["refs"])
    assert item["amount"] - item["qty"] * (501 + 37) - 123 - 234 - 56 == 211
    # A legacy SKU warning currently vetoes even the reconciled seller projection.
    assert not shop.get("partial"), shop.get("partial")


@pytest.mark.parametrize("changes", [None, {"price": "46.01"}, {"sold": "1"},
                                     {"returned": "1"}, {"sold": "2.5"}],
                         ids=["no-buyout", "amount", "quantity", "return", "fraction"])
def test_unproven_ym_stays_blocked_after_history(tmp_path, changes):
    files = financial("yandex") if changes is None else _case(**changes)
    shop, item = _roundtrip(tmp_path, files)
    assert not item["complete"] and item["missing"]
    assert item["qty"] is None and item["sales"] is None
    assert any(row["sku"] == item["sku"] for row in shop["partial"]["rows"])

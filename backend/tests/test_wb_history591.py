"""WB: a complete native settlement must survive the summary-history round trip."""
from contextlib import closing
from pathlib import Path
import sqlite3
from unittest.mock import patch
from uuid import uuid4

import pytest

from tasks.native_finance import summary_history
from tasks.native_finance.native_intake import build_configured_intake_preview
from test_history203 import financial
from test_wb73 import _docs
from test_wb81 import full81


def _round_trip(files):
    view = build_configured_intake_preview(
        "wildberries", "7100", files, "auto", reviewed_path=None
    )
    identity = ("synthetic-user", "wb591", "wildberries", "7100")
    # summary_history opens a fresh SQLite connection on each call.
    # Share an isolated in-memory database, never a configured file.
    uri = f"file:wb591-{uuid4().hex}?mode=memory&cache=shared"
    connect = sqlite3.connect
    sentinel = str(Path.cwd() / "wb591-memory-only")

    def open_memory(filename, **kwargs):
        assert filename == sentinel
        return connect(uri, uri=True, **kwargs)

    with closing(connect(uri, uri=True)), patch.object(summary_history.sqlite3, "connect", open_memory):
        summary_history.history(sentinel, identity, view, files)
        saved, = summary_history.history(sentinel, identity)
    return saved["pulse"]


def test_full_wb_history_keeps_reconciled_latest_period_eligible():
    pulse = _round_trip(full81())
    first, last = pulse["periods"]
    assert last == "2024-02-12/2024-02-18"
    item, = pulse["items66"]
    row, = [r for r in pulse["native81"] if r["period"] == last]
    assert item["complete"] is True and not item["missing"]
    assert item["sku"] == row["sku"] == "321"
    assert item["period"] == last and item["refs"] and row["refs"]
    assert item["qty"] == row["qty"] == 1
    assert item["sales"] == row["sales"] == 120000
    assert item["amount"] == row["net"] == 100000 - 7500 - 1000 - 300 - 9800
    assert [r["net"] for r in pulse["native81"] if r["period"] == first] == [84900]
    assert not pulse.get("partial"), "A two-week SKU fallback blocks the verified weekly WB result"


@pytest.mark.parametrize("case", ["missing_cost_breakdown", "missing_quantity", "summary_delta"])
def test_incomplete_wb_history_stays_blocked(case):
    files = {
        "missing_cost_breakdown": lambda: financial("wildberries"),
        "missing_quantity": lambda: _docs(qty=None),
        "summary_delta": lambda: _docs(delta=1),
    }[case]()
    pulse = _round_trip(files)
    item, = pulse["items66"]
    assert not item["complete"] and item["missing"]
    assert pulse.get("partial") and pulse["partial"]["rows"]
    assert not any(r["net"] is not None for r in pulse["native81"]
                   if r["period"] == pulse["periods"][-1])

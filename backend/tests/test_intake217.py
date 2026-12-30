import sqlite3

import pytest

from tasks.native_finance.archive216 import save
from tasks.native_finance.intake217 import MAX_BYTES, MAX_FILES, intake
from tasks.native_finance.provenance import ReviewedExports
from tasks.native_finance.receipt216 import report
from test_receipt216 import FORMS, LAYOUT, example


@pytest.fixture
def db():
    conn = sqlite3.connect(":memory:")
    yield conn
    conn.close()


@pytest.mark.parametrize("market", FORMS)
def test_admitted_bytes_and_metadata_binding(db, market):
    channel, plan, raw, meta, registry = example(market, amount=5)
    assert save(db, channel, plan)

    def submit(metadata, reviewed=registry):
        return intake(db, channel, plan, [raw, raw], reviewed,
                      {meta["sha256"]: metadata}, {meta["form"]: LAYOUT})

    assert submit(meta)["received"] == 5
    assert submit(dict(meta, sha256="0" * 64))["status"] == "conflict"
    assert submit(dict(meta, channel="other"))["status"] == "conflict"
    assert submit(meta, ReviewedExports())["status"] == "conflict"


@pytest.mark.parametrize("case", [
    "empty", "unknown", "mixed", "metadata", "too_many", "oversize", "blank", "not_list",
])
def test_replacement_clears_confirmation(db, case):
    channel, plan, raw, meta, registry = example("wildberries", amount=5)
    assert save(db, channel, plan)

    def submit(files):
        return intake(db, channel, plan, files, registry, {meta["sha256"]: meta})

    assert submit([raw])["status"] == "complete"
    files = {
        "empty": [], "unknown": [raw + b"x"], "mixed": [raw, b"unknown"],
        "metadata": [(raw, meta)], "too_many": [raw] * (MAX_FILES + 1),
        "oversize": [b"x" * (MAX_BYTES + 1)] if case == "oversize" else [],
        "blank": [b""], "not_list": raw,
    }[case]
    expected = "missing" if case == "empty" else "conflict"
    assert submit(files)["status"] == expected
    stored, = report(db, channel, plan["market"], plan["store"])
    assert stored["status"] == expected and stored["received"] is None

import sqlite3

import pytest

from tasks.native_finance.archive216 import save
from tasks.native_finance.journal217 import read, replace


PLAN = dict(market="ozon", store="shop", sku="A", batch="B", decision="move",
            start="2026-01-01", deadline="2026-01-02", end="2026-01-03",
            forecast=100, fee=5, donor_loss=0, qty=2, label="Перемещение")
EVENT = dict(market="ozon", store="shop", sku="A", batch="B",
             id="e1", kind="sale", amount=100, ref="r1")


@pytest.fixture
def db():
    conn = sqlite3.connect(":memory:")
    try:
        assert save(conn, 1, PLAN)
        conn.commit()
        yield conn
    finally:
        conn.close()


def test_full_replacement_and_rollback(db):
    rows = [EVENT, EVENT.copy(), dict(EVENT, amount=99),
            dict(EVENT, id="e2", kind="refund", parent="e1")]
    replace(db, 1, PLAN, rows)
    db.commit()
    assert read(db, 1, PLAN) == rows
    replace(db, 1, PLAN, [EVENT])
    assert read(db, 1, PLAN) == [EVENT]
    replace(db, 1, PLAN, [])
    assert read(db, 1, PLAN) == []
    db.rollback()
    assert read(db, 1, PLAN) == rows


@pytest.mark.parametrize("field", ["market", "store", "sku", "batch"])
def test_invalid_tail_preserves_snapshot(db, field):
    replace(db, 1, PLAN, [EVENT])
    with pytest.raises(ValueError):
        replace(db, 1, PLAN, [EVENT, {**EVENT, field: "other"}])
    assert read(db, 1, PLAN) == [EVENT]


def test_requires_archived_plan(db):
    with pytest.raises(ValueError):
        replace(db, 2, PLAN, [])
    with pytest.raises(ValueError):
        replace(db, 1, dict(PLAN, qty=3), [EVENT])
    with pytest.raises(ValueError):
        replace(db, 1, PLAN, [{"id": "e1"}])


def test_isolation(db):
    other = dict(PLAN, batch="C")
    assert save(db, 1, other)
    assert save(db, 2, PLAN)
    replace(db, 1, PLAN, [EVENT])
    replace(db, 1, other, [dict(EVENT, batch="C")])
    replace(db, 2, PLAN, [dict(EVENT, amount=7)])
    replace(db, 1, PLAN, [])
    assert read(db, 1, other) == [dict(EVENT, batch="C")]
    assert read(db, 2, PLAN) == [dict(EVENT, amount=7)]


def test_read_only_without_journal(db):
    db.execute("PRAGMA query_only=ON")
    assert read(db, 1, PLAN) == []


def test_reopen_read_only(tmp_path):
    path = tmp_path / "synthetic.sqlite"
    db = sqlite3.connect(path)
    try:
        assert save(db, 1, PLAN)
        replace(db, 1, PLAN, [EVENT, EVENT])
        db.commit()
    finally:
        db.close()
    reader = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    try:
        assert read(reader, 1, PLAN) == [EVENT, EVENT]
    finally:
        reader.close()

import sqlite3

import pytest

from tasks.native_finance.archive216 import history, save


def plan(**changes):
    base = dict(market="ozon", store="store", sku="sku", batch="batch",
                decision="move", start="2026-01-01", deadline="2026-01-02",
                end="2026-01-03", forecast=100, fee=5, donor_loss=0,
                qty=2, label="Перемещение")
    return {**base, **changes}


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    yield connection
    connection.close()


def test_immutable_snapshot(db):
    original = plan()
    assert save(db, 1, original)
    assert save(db, 1, dict(reversed(list(original.items()))))
    original["qty"] = 3
    assert not save(db, 1, original)
    assert not save(db, 1, plan(label="Другое"))
    assert not save(db, 1, plan(forecast=101))
    history(db, 1)[0]["qty"] = 9
    assert history(db, 1) == [plan()]


def test_scope(db):
    rows = [plan(), plan(market="yandex"), plan(store="other"),
            plan(sku="other"), plan(batch="other")]
    for row in rows:
        assert save(db, 1, row)
    assert save(db, "1", plan(qty=7))
    assert history(db, 1) == rows
    assert history(db, "1") == [plan(qty=7)]
    assert history(db, 2) == []


@pytest.mark.parametrize("changes", [
    {"qty": True}, {"qty": 0}, {"qty": -1}, {"qty": 1.5}, {"qty": None},
    {"label": "  "}, {"label": None}, {"label": 3}, {"forecast": 0},
    {"deadline": "2026-02-01"}, {"sku": ""},
])
def test_invalid_snapshot(db, changes):
    assert not save(db, 1, plan(**changes))
    assert history(db, 1) == []


def test_caller_owns_transaction(db):
    db.execute("BEGIN")
    assert save(db, "test", plan())
    db.rollback()
    assert history(db, "test") == []


def test_empty_read_only(db):
    db.execute("PRAGMA query_only=ON")
    assert history(db, 1) == []


def test_persisted_read_only(tmp_path):
    path = tmp_path / "synthetic.sqlite"
    writer = sqlite3.connect(path)
    try:
        assert save(writer, "test", plan())
        writer.commit()
    finally:
        writer.close()
    reader = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    try:
        assert history(reader, "test") == [plan()]
        assert history(reader, "other") == []
    finally:
        reader.close()

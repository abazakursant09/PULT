import sqlite3
from contextlib import closing

from tasks.native_finance.journal209 import journal
from tasks.native_finance.results210 import results


KEY = dict(market="ozon", store="123", sku="001", batch="007", qty=3,
           start="2024-02-01", end="2024-02-29")
PLAN = dict(KEY, gain=101, buy=500)
FIRST = dict(KEY, revision="r1", complete=True, net=302)
SECOND = dict(FIRST, revision="r2", net=-20)


def test_missing_table_is_read_only():
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("PRAGMA query_only=ON")
        assert results(db, "a", "ozon", "123") == []
        assert db.execute("SELECT name FROM sqlite_master").fetchall() == []


def test_current_revision_and_pending_plan_without_writes():
    with closing(sqlite3.connect(":memory:")) as db:
        journal(db, "a", dict(PLAN, batch="008"), [])
        journal(db, "a", PLAN, [FIRST, SECOND, FIRST])
        writes = db.total_changes
        db.execute("PRAGMA query_only=ON")
        expected = [
            dict(sku="001", batch="007", status="ok", forecast=303,
                 net=-20, variance=-323, reason=None),
            dict(sku="001", batch="008", status="hold", forecast=None,
                 net=None, variance=None, reason="missing_actual"),
        ]
        assert results(db, "a", "ozon", "123") == expected
        assert results(db, "a", "ozon", "123") == expected
        assert db.total_changes == writes


def test_exact_scope_and_no_cross_channel_history():
    with closing(sqlite3.connect(":memory:")) as db:
        journal(db, "a", PLAN, [FIRST])
        journal(db, "A", PLAN, [dict(FIRST, net=999)])
        assert results(db, "a", "ozon", "123")[0]["net"] == 302
        assert results(db, "A", "ozon", "123")[0]["net"] == 999
        assert results(db, "a", "yandex", "123") == []
        assert results(db, "a", "ozon", "0123") == []
        assert results(db, "other", "ozon", "123") == []


def test_corrupt_history_holds_and_unknown_ownership_is_hidden():
    with closing(sqlite3.connect(":memory:")) as db:
        journal(db, "a", PLAN, [FIRST])
        db.execute("UPDATE journal209 SET facts='broken'")
        row, = results(db, "a", "ozon", "123")
        assert row["reason"] == "invalid_history" and row["net"] is None
        db.execute("UPDATE journal209 SET batch='009'")
        assert results(db, "a", "ozon", "123")[0]["reason"] == "journal_mismatch"
        db.execute("UPDATE journal209 SET recommendation='broken'")
        assert results(db, "a", "ozon", "123") == []

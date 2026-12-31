import sqlite3
from contextlib import closing

from tasks.native_finance.journal209 import journal


KEY = dict(market="ozon", store="123", sku="001", batch="007", qty=3,
           start="2024-02-01", end="2024-02-29")
PLAN = dict(KEY, gain=101, buy=500)
FIRST = dict(KEY, revision="r1", complete=True, net=302)
SECOND = dict(FIRST, revision="r2", net=-20)


def test_read_repeat_and_revision():
    with closing(sqlite3.connect(":memory:")) as db:
        assert journal(db, "a", PLAN, [])["reason"] == "missing_actual"
        initial = journal(db, "a", PLAN, [FIRST])
        assert initial["variance"] == -1
        writes = db.total_changes
        assert journal(db, "a", PLAN, []) == initial
        assert journal(db, "a", PLAN, [FIRST]) == dict(initial, repeats=1)
        assert db.total_changes == writes
        corrected = journal(db, "a", PLAN, [SECOND])
        assert corrected == dict(initial, revision="r2", net=-20, variance=-323)
        assert journal(db, "a", PLAN, [FIRST]) == dict(corrected, repeats=1)
        assert journal(db, "a", PLAN, []) == corrected


def test_frozen_plan_and_channel_scope():
    with closing(sqlite3.connect(":memory:")) as db:
        initial = journal(db, "a", PLAN, [FIRST])
        other = dict(PLAN, store="456")
        foreign = dict(FIRST, store="456", net=999)
        assert journal(db, "a", PLAN, [foreign])["reason"] == "mismatch"
        assert journal(db, "a", other, [foreign]) == dict(status="hold", reason="channel_mismatch")
        assert journal(db, "a", dict(other, batch="new"), [])["reason"] == "channel_mismatch"
        assert journal(db, "a", dict(PLAN, gain=102), [])["reason"] == "plan_conflict"
        assert journal(db, "b", other, [])["reason"] == "missing_actual"
        assert journal(db, "b", other, [foreign])["net"] == 999
        assert journal(db, "a", dict(PLAN, batch="008"), [])["reason"] == "missing_actual"
        assert journal(db, "a", PLAN, []) == initial


def test_invalid_sequence_never_partially_saved():
    with closing(sqlite3.connect(":memory:")) as db:
        initial = journal(db, "a", PLAN, [FIRST])
        for bad in (dict(SECOND, revision="r4"), dict(SECOND, net=0),
                    dict(SECOND, revision="r3", complete=False)):
            result = journal(db, "a", PLAN, [SECOND, bad])
            assert result["status"] == "hold" and "net" not in result
            assert journal(db, "a", PLAN, []) == initial
        assert journal(db, "a", PLAN, [SECOND])["repeats"] == 0


def test_does_not_commit_outer_transaction():
    with closing(sqlite3.connect(":memory:")) as db:
        journal(db, "a", PLAN, [])
        db.execute("BEGIN")
        journal(db, "a", PLAN, [FIRST])
        db.rollback()
        assert journal(db, "a", PLAN, [])["reason"] == "missing_actual"

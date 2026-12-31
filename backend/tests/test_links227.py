import sqlite3
from contextlib import closing

import pytest

from tasks.native_finance.links227 import recall, save


LINK = dict(market="ozon", store="7100", sku="001", unit="шт", supplier="А",
            article="Ab-01", product="p1", confirmed=True)


def test_replace_only_one_channel_and_keep_distinct_shops():
    with closing(sqlite3.connect(":memory:")) as db:
        assert recall(db, "one") == []
        other = dict(LINK, product="p2")
        save(db, "two", [other])
        rows = [LINK, dict(other, store="7200", article="B"),
                dict(other, market="yandex", article="B")]
        save(db, "one", rows + [LINK.copy()])
        assert recall(db, "one") == rows
        save(db, "one", [other])
        assert recall(db, "one") == [other]
        save(db, "one", [])
        assert recall(db, "one") == []
        assert recall(db, "two") == [other]


def test_conflicts_leave_previous_snapshot_unchanged():
    with closing(sqlite3.connect(":memory:")) as db:
        previous = dict(LINK, sku="old")
        save(db, "one", [previous])
        for changes in (dict(store="7200", sku="002"), dict(supplier="Б"),
                        dict(article="B"), dict(unit="кг")):
            conflict = dict(LINK, product="p2", **changes)
            with pytest.raises(ValueError):
                save(db, "one", [LINK, conflict])
            assert recall(db, "one") == [previous]


def test_strict_confirmation_and_identifiers():
    with closing(sqlite3.connect(":memory:")) as db:
        for bad in (None, [None], [{}], [dict(LINK, confirmed=1)], [dict(LINK, confirmed=False)],
                    [dict(LINK, product=" ")], [dict(LINK, sku=1)]):
            with pytest.raises(ValueError):
                save(db, "one", bad)
        for channel in (None, "", " "):
            with pytest.raises(ValueError):
                save(db, channel, [LINK])
            with pytest.raises(ValueError):
                recall(db, channel)


def test_caller_controls_rollback():
    with closing(sqlite3.connect(":memory:")) as db:
        save(db, "one", [LINK])
        assert db.in_transaction
        db.commit()
        save(db, "one", [])
        save(db, "two", [LINK])
        db.rollback()
        assert recall(db, "one") == [LINK]
        assert recall(db, "two") == []

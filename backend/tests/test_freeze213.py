import sqlite3

import pytest

from tasks.native_finance.freeze213 import freeze, plans


PLAN = dict(market="ozon", store="shop", sku="001", batch="a", decision="move",
            start="2024-02-28", deadline="2024-02-29", end="2024-03-01",
            forecast=101, fee=11, donor_loss=0)


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    yield connection
    connection.close()


def test_insert_only(db):
    assert plans(db, "one") == []
    assert freeze(db, "one", PLAN) is True
    changes = db.total_changes
    assert freeze(db, "one", dict(reversed(PLAN.items()))) is True
    for change in (dict(decision="fast"), dict(forecast=102), dict(fee=0),
                   dict(donor_loss=1), dict(deadline=PLAN["end"])):
        assert freeze(db, "one", dict(PLAN, **change)) is False
    assert db.total_changes == changes
    assert plans(db, "one") == [PLAN]


def test_identity_and_channels(db):
    assert freeze(db, 1, PLAN)
    for change in (dict(market="yandex"), dict(store="other"), dict(sku="002"),
                   dict(batch="b")):
        assert freeze(db, 1, dict(PLAN, **change))
    other = dict(PLAN, decision="fast")
    assert freeze(db, 2, other)
    assert plans(db, 2) == [other]
    assert len(plans(db, 1)) == 5


def test_inclusive_and_caller_rollback(db):
    plan = dict(PLAN, start=PLAN["deadline"], end=PLAN["deadline"], forecast=1, fee=0)
    db.execute("BEGIN")
    assert freeze(db, "one", plan)
    assert plans(db, "one") == [plan]
    db.rollback()
    assert plans(db, "one") == []


@pytest.mark.parametrize("field", PLAN)
def test_required(db, field):
    plan = PLAN.copy()
    del plan[field]
    assert freeze(db, "one", plan) is False
    assert plans(db, "one") == []


@pytest.mark.parametrize("change", [
    dict(market="unknown"), dict(store=" "), dict(sku=None), dict(batch=""),
    dict(decision="hold"), dict(start="20240228"), dict(deadline="2024-02-30"),
    dict(end=None), dict(start="2024-03-01"), dict(end="2024-02-28"),
    dict(forecast=0), dict(forecast=True), dict(forecast=1.5), dict(fee=-1),
    dict(fee=False), dict(donor_loss=-1), dict(donor_loss="0"),
])
def test_invalid(db, change):
    assert freeze(db, "one", dict(PLAN, **change)) is False
    assert plans(db, "one") == []

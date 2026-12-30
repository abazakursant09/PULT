import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing

import pytest

from archive209 import save209
from session369 import Session369


A, B = 'a'*64, 'b'*64
PERIOD = '2026-05-01/2026-05-31'
KEY = 'owner239:' + json.dumps([A, 'ozon', 'one', PERIOD])
COST = 'cost82:' + json.dumps([A, 'ozon', 'one'])
SECOND = 'owner239:' + json.dumps([B, 'wildberries', 'two', PERIOD])
PRICE = json.dumps({json.dumps(['001', PERIOD, None, 1]): [15000, 0]})
VALUE = '["0","120,50","15"]'
NEW = '["10","120,50","15"]'


def test_individual_revisions(tmp_path):
    path = tmp_path/'history.sqlite'
    first = Session369(path, 'seller', {A, B})
    assert first.read() == {}
    assert first.put(KEY, VALUE) == first.put(KEY, VALUE) == 1
    assert first.put(COST, PRICE) == first.put(SECOND, VALUE) == 1
    limited = Session369(path, 'seller', {A})
    assert limited.put(KEY, NEW) == limited.put(KEY, NEW) == 2
    assert limited.read() == {KEY: NEW, COST: PRICE}
    assert Session369(path, 'seller', {A,B}).read() == {KEY: NEW, COST: PRICE, SECOND: VALUE}
    assert Session369(path, 'seller', set()).read() == {}
    with closing(sqlite3.connect(path)) as db:
        assert db.execute('SELECT count(*) FROM history369').fetchone() == (4,)


def test_isolation_and_rejection(tmp_path):
    path = tmp_path/'history.sqlite'
    auth = {A}
    seller = Session369(path, 'seller', auth)
    auth.add(B)
    with pytest.raises(PermissionError):
        seller.put(SECOND, VALUE)
    seller.put(KEY, VALUE)
    other = Session369(path, 'other', {A,B})
    assert other.read() == {}
    with pytest.raises(PermissionError):
        other.put(KEY, NEW)
    for key in [KEY.replace('one','two'), KEY.replace('ozon','wildberries')]:
        with pytest.raises(PermissionError):
            seller.put(key, NEW)
    for key, value in [('token','secret'), ('owner239:[]',VALUE), (KEY,'["1",2]'), (COST,'not JSON')]:
        with pytest.raises(ValueError):
            seller.put(key, value)
    other.put(SECOND, NEW)
    assert other.read() == {SECOND: NEW}
    assert seller.read() == {KEY: VALUE}


def test_existing_scope_and_parallel_writes(tmp_path):
    path = tmp_path/'history.sqlite'
    save209(path, 'seller', {KEY: VALUE})
    with pytest.raises(PermissionError):
        Session369(path, 'other', {A}).put(COST, PRICE)
    session = Session369(path, 'seller', {A})
    with ThreadPoolExecutor(3) as pool:
        updates = [(KEY,VALUE), (COST,PRICE), (KEY,VALUE)]
        assert list(pool.map(lambda pair: session.put(*pair), updates)) == [1,1,1]
    assert session.read() == {KEY: VALUE, COST: PRICE}


@pytest.mark.parametrize('damage', [
    "UPDATE history369 SET value='[\"1\",\"2\",\"3\"]' WHERE rev=2",
    "DELETE FROM history369 WHERE rev=2",
    "UPDATE history369 SET scope='foreign' WHERE rev=2",
])
def test_explicit_recovery(tmp_path, damage):
    path = tmp_path/'recovery.sqlite'
    session = Session369(path, 'seller', {A})
    session.put(KEY, VALUE)
    session.put(KEY, NEW)
    session.put(COST, PRICE)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute(damage)
    reopened = Session369(path, 'seller', {A})
    with pytest.raises(ValueError):
        reopened.read()
    with pytest.raises(ValueError):
        reopened.put(KEY, VALUE)
    for revision in [True, 0, 2, 3]:
        with pytest.raises(ValueError):
            reopened.recover(KEY, revision)
    assert reopened.recover(KEY, 1) == 3
    assert session.read() == {KEY: VALUE, COST: PRICE}
    assert session.put(KEY, VALUE) == 3
    assert session.put(KEY, NEW) == 4


def test_reject_bad_prior_and_wrong_owner(tmp_path):
    path = tmp_path/'isolation.sqlite'
    account = Session369(path, 'seller', {A,B})
    account.put(KEY, VALUE)
    account.put(KEY, NEW)
    account.put(SECOND, VALUE)
    for other in (Session369(path, 'seller', {B}), Session369(path, 'other', {A})):
        with pytest.raises(PermissionError):
            other.recover(KEY, 1)
    with pytest.raises(ValueError):
        account.put(KEY.replace(', ',','), NEW)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('UPDATE history369 SET value=? WHERE key=? AND rev=1', (NEW,KEY))
    with pytest.raises(ValueError):
        account.read()
    with pytest.raises(ValueError):
        account.recover(KEY, 1)
    assert Session369(path, 'seller', {B}).read() == {SECOND: VALUE}


def test_rollback_does_not_overwrite(tmp_path):
    path = tmp_path/'rollback.sqlite'
    session = Session369(path, 'seller', {A})
    session.put(KEY, VALUE)
    session.put(KEY, NEW)
    assert session.recover(KEY, 1) == 3
    assert session.read() == {KEY: VALUE}
    assert session.recover(KEY, 2) == 4
    assert session.read() == {KEY: NEW}
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('DELETE FROM history369 WHERE key=?', (KEY,))
    with pytest.raises(ValueError):
        session.read()
    with pytest.raises(ValueError):
        session.put(KEY, VALUE)


@pytest.mark.parametrize('damage', [
    "UPDATE history369 SET value='[\"1\",\"2\",\"3\"]' WHERE rev=2",
    "DELETE FROM history369 WHERE rev=2",
    "UPDATE history369 SET scope='foreign' WHERE rev=2",
])
def test_explicit_recovery(tmp_path, damage):
    path = tmp_path/'recovery.sqlite'
    session = Session369(path, 'seller', {A})
    session.put(KEY, VALUE)
    session.put(KEY, NEW)
    session.put(COST, PRICE)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute(damage)
    reopened = Session369(path, 'seller', {A})
    with pytest.raises(ValueError):
        reopened.read()
    with pytest.raises(ValueError):
        reopened.put(KEY, VALUE)
    for revision in [True, 0, 2, 3]:
        with pytest.raises(ValueError):
            reopened.recover(KEY, revision)
    assert reopened.recover(KEY, 1) == 3
    assert session.read() == {KEY: VALUE, COST: PRICE}
    assert session.put(KEY, VALUE) == 3
    assert session.put(KEY, NEW) == 4


def test_reject_bad_prior_and_wrong_owner(tmp_path):
    path = tmp_path/'isolation.sqlite'
    account = Session369(path, 'seller', {A,B})
    account.put(KEY, VALUE)
    account.put(KEY, NEW)
    account.put(SECOND, VALUE)
    for other in (Session369(path, 'seller', {B}), Session369(path, 'other', {A})):
        with pytest.raises(PermissionError):
            other.recover(KEY, 1)
    with pytest.raises(ValueError):
        account.put(KEY.replace(', ',','), NEW)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('UPDATE history369 SET value=? WHERE key=? AND rev=1', (NEW,KEY))
    with pytest.raises(ValueError):
        account.read()
    with pytest.raises(ValueError):
        account.recover(KEY, 1)
    assert Session369(path, 'seller', {B}).read() == {SECOND: VALUE}


def test_rollback_does_not_overwrite(tmp_path):
    path = tmp_path/'rollback.sqlite'
    session = Session369(path, 'seller', {A})
    session.put(KEY, VALUE)
    session.put(KEY, NEW)
    assert session.recover(KEY, 1) == 3
    assert session.read() == {KEY: VALUE}
    assert session.recover(KEY, 2) == 4
    assert session.read() == {KEY: NEW}
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('DELETE FROM history369 WHERE key=?', (KEY,))
    with pytest.raises(ValueError):
        session.read()
    with pytest.raises(ValueError):
        session.put(KEY, VALUE)

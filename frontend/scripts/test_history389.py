import json
import sqlite3
from contextlib import closing
from hashlib import sha256

import pytest

from history389 import History389, RevisionConflict
from session369 import Session369


SHOP = ('one', 'ozon', '7100')
VALUE = '["0","120,50","15"]'
NEW = '["10","120,50","15"]'


def test_two_writers_and_retry(tmp_path):
    path = tmp_path / 'history.db'
    first = History389(path, 'seller', [SHOP])
    second = History389(path, 'seller', [SHOP])
    assert first.put(key(), VALUE, expected=0) == 1
    assert first.put(key(), VALUE, expected=0) == 1
    assert second.read_item(key()) == (VALUE, 1)
    assert first.put(key(), NEW, expected=1) == 2
    assert first.put(key(), NEW, expected=1) == 2
    for stale in (0, 1):
        with pytest.raises(RevisionConflict):
            second.put(key(), VALUE, expected=stale)
    with pytest.raises(RevisionConflict):
        second.put(key(), NEW, expected=0)
    assert second.read_item(key()) == (NEW, 2)
    assert second.put(key(), VALUE, expected=2) == 3


@pytest.mark.parametrize('invalid', [True, -1, '0', 1.0])
def test_invalid_expected(tmp_path, invalid):
    h = History389(tmp_path / 'history.db', 'seller', [SHOP])
    with pytest.raises(ValueError):
        h.put(key(), VALUE, expected=invalid)
    assert h.read() == {}


def test_verified_recovery(tmp_path):
    path = tmp_path / 'history.db'
    h = History389(path, 'seller', [SHOP])
    h.put(key(), VALUE)
    h.put(key(), NEW)
    h.put(key(), VALUE)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('UPDATE history369 SET value=? WHERE rev=2', (VALUE,))
    with pytest.raises(ValueError):
        h.read()
    with pytest.raises(ValueError):
        h.recover(key(), 2, expected=3)
    with pytest.raises(RevisionConflict):
        h.recover(key(), 1, expected=2)
    assert h.recover(key(), 1, expected=3) == 4
    assert h.recover(key(), 1, expected=3) == 4
    assert History389(path, 'seller', [SHOP]).read_item(key()) == (VALUE, 4)
    assert h.put(key(), NEW, expected=4) == 5


def test_same_merchant_after_logout(tmp_path):
    path = tmp_path / 'history.db'
    h = History389(path, 'seller', [SHOP])
    h.put(key(), VALUE)
    h.put(key(), NEW)
    h.close()
    other = History389(path, 'other', [SHOP])
    assert other.read() == {}
    for session in (h, other):
        with pytest.raises(PermissionError):
            session.read_item(key())
        with pytest.raises(PermissionError):
            session.put(key(), VALUE, expected=2)
        with pytest.raises(PermissionError):
            session.recover(key(), 1, expected=2)
    assert other.put(key(uid='other'), VALUE, expected=0) == 1
    assert History389(path, 'seller', [SHOP]).read() == {key(): NEW}


def key(uid='seller', store='one', market='ozon', external='7100'):
    channel = sha256(json.dumps([uid, 'one', 'ozon', external]).encode()).hexdigest()
    scope = sha256(b'cost-v1:' + channel.encode()).hexdigest()
    return 'owner239:' + json.dumps([scope, market, store, '2026-05-01/2026-05-31'])


def test_restore(tmp_path):
    path = tmp_path / 'history.db'
    history = History389(path, 'seller', [SHOP])
    assert history.put(key(), VALUE) == 1
    assert history.put(key(), VALUE) == 1
    history.close()
    assert History389(path, 'seller', [SHOP]).read() == {key(): VALUE}
    assert History389(path, 'other', [SHOP]).read() == {}
    assert History389(path, 'seller', []).read() == {}
    assert History389(path, 'seller', [('one', 'ozon', '7200')]).read() == {}


@pytest.mark.parametrize('bad', [key(store='two'), key(market='ym'), key(uid='other'),
                                 key(external='7200')])
def test_refuse_before_binding(tmp_path, bad):
    shops = [SHOP]
    history = History389(tmp_path / 'history.db', 'seller', shops)
    shops.clear()
    with pytest.raises(PermissionError):
        history.put(bad, VALUE)
    assert history.read() == {}
    assert history.put(key(), VALUE) == 1


def test_untrusted_existing_binding(tmp_path):
    path = tmp_path / 'history.db'
    bad = key(store='two')
    scope = json.loads(bad.split(':', 1)[1])[0]
    Session369(path, 'seller', {scope}).put(bad, VALUE)
    with pytest.raises(PermissionError):
        History389(path, 'seller', [SHOP]).read()


def test_invalid_identity_before_sqlite(tmp_path):
    path = tmp_path / 'history.db'
    for uid in (None, '', ' ', False):
        with pytest.raises(ValueError):
            History389(path, uid, [SHOP])
    with pytest.raises(ValueError):
        History389(path, 'seller', [SHOP, ('one', 'ozon', '7200')])
    assert not path.exists()


def test_logout(tmp_path):
    history = History389(tmp_path / 'history.db', 'seller', [SHOP])
    history.put(key(), VALUE)
    history.close()
    history.close()
    with pytest.raises(PermissionError):
        history.read()
    with pytest.raises(PermissionError):
        history.put(key(), VALUE)

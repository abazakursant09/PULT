"""Synthetic offline integration: independent editors sharing one SQLite file."""
import json
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from threading import Barrier

import pytest

if __package__:
    from .history389 import History389, RevisionConflict
    from .host449 import Host449
else:
    from history389 import History389, RevisionConflict
    from host449 import Host449


SHOP = ('one', 'ozon', '7100')
OTHER = ('two', 'ozon', '7200')
OLD, LEFT, RIGHT = ('["0","120,50","15"]', '["10","120,50","15"]', '["20","120,50","15"]')


def key(uid='seller', shop=SHOP, *, market=None, store=None):
    channel = sha256(json.dumps([uid, *shop]).encode()).hexdigest()
    scope = sha256(('cost-v1:' + channel).encode()).hexdigest()
    return 'owner239:' + json.dumps([scope, market or shop[1], store or shop[0],
                                     '2026-05-01/2026-05-31'])


@pytest.fixture
def editors(tmp_path):
    path = tmp_path / 'editors.sqlite'
    a = Host449(path, 'seller', [SHOP])
    b = Host449(path, 'seller', [SHOP])
    history = History389(path, 'seller', [SHOP])
    try:
        assert a.put(key(), OLD) == 1
        assert b.read() == {key(): OLD}
        yield a, b, history
    finally:
        a.close()
        b.close()
        history.close()


def test_concurrent_edits_have_one_winner(editors):
    a, b, history = editors
    ready = Barrier(2)

    def save(editor, value):
        ready.wait(timeout=10)
        try:
            return editor.put(key(), value)
        except RevisionConflict:
            return None

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(save, (a, b), (LEFT, RIGHT)))
    assert results.count(2) == results.count(None) == 1
    winner = (LEFT, RIGHT)[results.index(2)]
    loser = (a, b)[results.index(None)]
    with pytest.raises(RevisionConflict):
        loser.put(key(), OLD)
    assert history.read_item(key()) == (winner, 2)
    assert loser.read() == {key(): winner}
    assert loser.put(key(), OLD) == 3


def test_recovery_invalidates_both_editors_even_when_value_repeats(editors):
    a, b, history = editors
    assert a.put(key(), LEFT) == 2
    assert history.recover(key(), 1, expected=2) == 3
    # b still sees the very same text as the recovered version, but at revision 1.
    for editor in (a, b):
        with pytest.raises(RevisionConflict):
            editor.put(key(), RIGHT)
    assert history.read_item(key()) == (OLD, 3)
    assert b.read() == {key(): OLD}
    assert b.put(key(), RIGHT) == 4


def test_retry_after_commit_and_after_intervening_edit(editors):
    a, b, history = editors
    # Commit without delivering the acknowledgement to either editor.
    assert history.put(key(), LEFT, expected=1) == 2
    assert a.put(key(), LEFT) == 2
    assert a.put(key(), LEFT) == 2
    assert a.put(key(), RIGHT) == 3
    with pytest.raises(RevisionConflict):
        b.put(key(), LEFT)
    assert history.read_item(key()) == (RIGHT, 3)


def test_logout_revokes_only_closed_editor(editors):
    a, b, history = editors
    a.close()
    a.close()
    with pytest.raises(PermissionError):
        a.read()
    with pytest.raises(PermissionError):
        a.put(key(), LEFT)
    assert b.put(key(), RIGHT) == 2
    assert history.read_item(key()) == (RIGHT, 2)


def test_permissions_same_merchant_and_forged_bindings(tmp_path):
    path = tmp_path / 'permissions.sqlite'
    owner = Host449(path, 'seller', [SHOP, OTHER])
    limited = Host449(path, 'seller', [SHOP])
    foreign = Host449(path, 'foreign', [SHOP])
    try:
        assert owner.put(key(shop=OTHER), LEFT) == 1
        for denied in (key(shop=OTHER), key(store='two'), key(market='ym'), key('foreign')):
            with pytest.raises(PermissionError):
                limited.put(denied, RIGHT)
        assert limited.read() == {}
        assert owner.put(key(), OLD) == 1
        assert foreign.read() == {}
        with pytest.raises(PermissionError):
            foreign.put(key(), RIGHT)
        assert foreign.put(key('foreign'), RIGHT) == 1
        assert foreign.read() == {key('foreign'): RIGHT}
        assert limited.read() == {key(): OLD}
        assert owner.read() == {key(): OLD, key(shop=OTHER): LEFT}
    finally:
        owner.close()
        limited.close()
        foreign.close()

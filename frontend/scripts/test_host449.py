import json
from hashlib import sha256

import pytest

if __package__:
    from .history389 import History389, RevisionConflict
    from .host449 import Host449
else:
    from history389 import History389, RevisionConflict
    from host449 import Host449


SHOPS = [('one', 'ozon', '7100')]
CHANNEL = sha256(json.dumps(['seller', *SHOPS[0]]).encode()).hexdigest()
SCOPE = sha256(('cost-v1:' + CHANNEL).encode()).hexdigest()


def key(period):
    return 'owner239:' + json.dumps([SCOPE, 'ozon', 'one', period])


A = key('2026-05-01/2026-05-31')
B = key('2026-06-01/2026-06-30')
OLD = '["0","120,50","15"]'
NEW = '["10","120,50","15"]'
EDIT = '["20","120,50","15"]'


@pytest.fixture
def sessions(tmp_path):
    path = tmp_path / 'shared.db'
    return Host449(path, 'seller', SHOPS), Host449(path, 'seller', SHOPS)


def test_two_sessions_conflict_until_explicit_read(sessions):
    first, second = sessions
    assert first.put(A, OLD) == 1
    with pytest.raises(RevisionConflict):
        second.put(A, EDIT)
    assert second.read() == {A: OLD}
    assert first.put(A, NEW) == 2
    for _ in range(2):
        with pytest.raises(RevisionConflict):
            second.put(A, EDIT)
    assert second.read() == {A: NEW}
    assert second.put(A, EDIT) == 3
    assert first.read() == {A: EDIT}


def test_independent_keys_and_retry(sessions):
    first, second = sessions
    assert first.put(A, OLD) == 1
    assert first.put(A, NEW) == 2
    assert first.put(B, OLD) == 1
    assert second.read() == {A: NEW, B: OLD}
    assert first.put(A, EDIT) == 3
    assert second.put(B, NEW) == 2
    assert second.put(B, NEW) == 2
    with pytest.raises(RevisionConflict):
        second.put(A, OLD)


def test_commit_between_enumeration_and_item(sessions, monkeypatch):
    first, second = sessions
    first.put(A, OLD)
    original = History389.read

    def interleave(history):
        listed = original(history)
        first.put(A, NEW)
        return listed

    monkeypatch.setattr(History389, 'read', interleave)
    assert second.read() == {A: NEW}
    assert second.put(A, EDIT) == 3


def test_lost_acknowledgement(sessions, monkeypatch):
    first, second = sessions
    first.put(A, OLD)
    second.read()
    original = History389.put

    def lost(history, key, value, *, expected):
        assert expected == 1
        assert original(history, key, value, expected=expected) == 2
        raise TimeoutError

    with monkeypatch.context() as patch:
        patch.setattr(History389, 'put', lost)
        with pytest.raises(TimeoutError):
            second.put(A, NEW)
    assert second.put(A, NEW) == 2
    assert second.put(A, EDIT) == 3


def test_logout_is_local(sessions):
    first, second = sessions
    first.put(A, OLD)
    first.close()
    first.close()
    with pytest.raises(PermissionError):
        first.read()
    with pytest.raises(PermissionError):
        first.put(A, NEW)
    assert second.read() == {A: OLD}
    assert second.put(A, NEW) == 2

"""Offline history for one authenticated session. Only the host supplies uid and shops."""
import json
import sqlite3
from contextlib import closing
from hashlib import sha256
from pathlib import Path
from threading import Lock

if __package__:
    from .archive209 import _account, _validate
    from .session369 import Session369
else:
    from archive209 import _account, _validate
    from session369 import Session369


class RevisionConflict(ValueError):
    """The caller must reload before submitting a different value."""


class History389:
    def __init__(self, path: Path, uid: str | int, shops: list[tuple[str, str, str]]):
        if not (type(uid) is int and uid > 0 or
                isinstance(uid, str) and uid and uid.strip() == uid):
            raise ValueError('Нужен подтверждённый пользователь')
        account = str(uid)
        _account(account)
        allowed = set()
        stores = {}
        if not isinstance(shops, list):
            raise ValueError('Нужен список доступных магазинов')
        for row in shops:
            if not (isinstance(row, tuple) and len(row) == 3 and
                    all(isinstance(v, str) and v and v.strip() == v for v in row)):
                raise ValueError('Неполные реквизиты магазина')
            store, market, external = row
            if stores.setdefault(store, row) != row:
                raise ValueError('Противоречивые реквизиты магазина')
            # Match owner_pulse.overview exactly, including the JSON type of uid.
            channel = sha256(json.dumps((uid, store, market, external), sort_keys=True).encode()).hexdigest()
            scope = sha256(('cost-v1:' + channel).encode()).hexdigest()
            allowed.add((scope, market, store))
        self._allowed = frozenset(allowed)
        self._lock = Lock()
        self._session = Session369(path, account, {s for s, _, _ in allowed})

    def _active(self) -> Session369:
        if self._session is None:
            raise PermissionError('Сеанс завершён. Войдите снова.')
        return self._session

    def _check(self, key, value):
        if _validate(key, value) not in self._allowed:
            raise PermissionError('История недоступна для этого магазина или площадки')

    def put(self, key: str, value: str, expected: int | None = None) -> int:
        """Zero means create only; None retains the original unconditional write."""
        return self._write(key, value, expected, None)

    def recover(self, key: str, revision: int, expected: int | None = None) -> int:
        """Append a verified prior revision without deleting the disputed history."""
        return self._write(key, None, expected, revision)

    def _write(self, key, value, expected, revision):
        with self._lock:
            session = self._active()
            if expected is not None and (type(expected) is not int or expected < 0):
                raise ValueError('Нужен неотрицательный номер текущей версии.')
            restoring = value is None
            if restoring:
                if type(revision) is not int or revision < 1:
                    raise ValueError('Выберите предыдущую версию.')
            else:
                self._check(key, value)
                if expected is None:
                    return session.put(key, value)

            # Session369.put/recover own their transactions. Use their primitives
            # here so a second connection cannot slip between comparison and append.
            with closing(sqlite3.connect(session._path)) as db, db:
                db.execute('BEGIN IMMEDIATE')
                scope, token = session._binding(db, key, create=not restoring)
                rev, start = session._head(db, key, scope, token)
                if restoring:
                    if revision >= rev:
                        raise ValueError('Выберите предыдущую версию.')
                    value = session._verified(db, key, scope, revision, revision)
                    self._check(key, value)
                current = None
                if rev and (not restoring or start == rev and rev > 1 and expected == rev - 1):
                    current = session._verified(db, key, scope, start, rev)
                if expected is not None and expected != rev:
                    if expected == rev - 1 and current == value:
                        return rev
                    raise RevisionConflict('История изменилась. Обновите данные и повторите.')
                if not restoring and current == value:
                    return rev
                return session._append(db, key, value, scope, token, rev + 1,
                                       rev + 1 if restoring else start)

    def read_item(self, key: str) -> tuple[str, int]:
        """Read an existing value and its optimistic token in the same snapshot."""
        with self._lock:
            session = self._active()
            with closing(sqlite3.connect(session._path)) as db:
                db.execute('BEGIN')
                scope, token = session._binding(db, key)
                rev, start = session._head(db, key, scope, token)
                if not rev:
                    raise KeyError(key)
                value = session._verified(db, key, scope, start, rev)
                self._check(key, value)
                return value, rev

    def read(self) -> dict[str, str]:
        with self._lock:
            values = self._active().read()
            for key, value in values.items():
                self._check(key, value)
            return values

    def close(self) -> None:
        """Call on logout. Session369 opens and closes SQLite per operation."""
        with self._lock:
            self._session = None
            self._allowed = frozenset()

"""One-way import from a closed, checkpointed History389 file. Caller owns the PG transaction."""
import asyncio
import sqlite3
from contextlib import closing
from hashlib import sha256
from pathlib import Path

from sqlalchemy import text

from .check570 import check570, scopes570
from .pg570 import put570, snapshot570
from .session369 import Session369


class _Reader:
    # Session369.__init__ creates tables. Reuse just its read-side integrity checks.
    _binding = Session369._binding
    _head = Session369._head
    _verified = Session369._verified

    def __init__(self, uid, scopes):
        self._account = uid
        self._scopes = frozenset(scopes)

    def histories(self, source):
        values = {}
        rows = source.execute(
            'SELECT key,scope FROM heads369 WHERE account=? '
            'UNION SELECT key,scope FROM history369 WHERE account=?',
            (self._account, self._account))
        for key, scope in rows:
            if scope not in self._scopes:
                continue
            bound, token = self._binding(source, key)
            if bound != scope:
                raise ValueError('Магазин не совпадает с областью сохранённой истории.')
            rev, start = self._head(source, key, bound, token)
            # Recovery resets start, but older rows can still be available.
            self._verified(source, key, bound, start, rev)
            revisions = source.execute(
                'SELECT rev FROM history369 WHERE account=? AND key=? ORDER BY rev',
                (self._account, key))
            history = []
            for (number,) in revisions:
                if type(number) is not int or number != len(history) + 1 or number > rev:
                    raise ValueError('Некорректная версия истории SQLite.')
                history.append(self._verified(source, key, bound, number, number))
            values[key] = history
        return values


def _read_only(path, uid, scopes):
    file = Path(path)
    if file.is_symlink() or not file.is_file():
        raise ValueError('Укажите существующий локальный файл истории SQLite.')
    file = file.resolve(strict=True)
    # immutable avoids creating SQLite sidecars but ignores uncheckpointed changes.
    for suffix in ('-wal', '-journal'):
        journal = file.with_name(file.name + suffix)
        if journal.exists() and journal.stat().st_size:
            raise ValueError('Нужен закрытый файл SQLite без незавершённых журналов.')
    try:
        with closing(sqlite3.connect(file.as_uri() + '?mode=ro&immutable=1', uri=True)) as source:
            source.execute('PRAGMA query_only=ON')
            source.execute('PRAGMA trusted_schema=OFF')
            source.execute('BEGIN')
            return _Reader(uid, scopes).histories(source)
    except (sqlite3.Error, PermissionError) as exc:
        raise ValueError('Не удалось проверить историю SQLite для выбранных магазинов.') from exc


async def migrate570(db, path, uid, shops) -> int:
    """Replay retained revisions in order; return the number of new keys."""
    shops = list(shops)
    scopes = scopes570(uid, shops)
    if not scopes:
        return 0
    values = await asyncio.to_thread(_read_only, path, uid, scopes)
    for key, history in values.items():
        for value in history:
            check570(uid, shops, key, value)
    if not values:
        return 0
    existing = await snapshot570(db, uid, shops)
    imported = 0
    for key, history in sorted(values.items()):
        if key in existing:
            continue
        # Match put570's transaction lock. Its retry logic cannot distinguish
        # a concurrent creation with the same first value from our own insert.
        digest = sha256(key.encode()).digest()
        lock = int.from_bytes(digest[:8], 'big', signed=True)
        await db.execute(text("SELECT pg_advisory_xact_lock(CAST(:lock AS bigint))"),
                         {'lock': lock})
        params = dict(uid=uid, scope=check570(uid, shops, key, history[0]),
                      digest=digest.hex(), key=key)
        found = await db.execute(text("""
            SELECT 1 FROM finance_history570
            WHERE uid=:uid AND scope=:scope AND digest=:digest LIMIT 1
        """), params)
        if found.first() is not None:
            continue
        for expected, value in enumerate(history):
            saved = await put570(db, uid, shops, key, value, expected=expected)
            if saved == expected and expected and value == history[expected - 1]:
                # put570 coalesces retries. Preserve an explicit SQLite repeat.
                result = await db.execute(text("""
                    INSERT INTO finance_history570 (uid, scope, digest, item_key, value, revision)
                    SELECT uid, scope, digest, item_key, value, revision + 1
                    FROM finance_history570
                    WHERE uid=:uid AND scope=:scope AND digest=:digest AND item_key=:key
                      AND revision=:rev AND value=:value
                    RETURNING revision
                """), dict(params, rev=expected, value=value))
                saved = result.scalar_one()
            if saved != expected + 1:
                raise RuntimeError('Нарушена последовательность версий при переносе.')
        imported += 1
    return imported

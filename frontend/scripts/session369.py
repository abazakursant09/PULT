"""Offline bridge. Only the trusted harness supplies account, path and cost scopes."""
import hashlib
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path

if __package__:
    from .archive209 import _account, _validate
else:
    from archive209 import _account, _validate


def _digest(*fields):
    return hashlib.sha256(json.dumps(fields, separators=(',', ':')).encode()).hexdigest()


def _check(ok):
    if not ok:
        raise ValueError('История повреждена. Выберите проверенную предыдущую ревизию.')


class Session369:
    def __init__(self, path: Path, account: str, scopes: set[str]):
        _account(account)
        if not isinstance(scopes, (set, frozenset)) or not all(
                isinstance(s, str) and re.fullmatch('[0-9a-f]{64}', s) for s in scopes):
            raise ValueError('Некорректный список разрешённых магазинов.')
        self._path = Path(path)
        self._account = account
        self._scopes = frozenset(scopes)
        with closing(sqlite3.connect(self._path)) as db, db:
            db.execute('CREATE TABLE IF NOT EXISTS scopes209('
                       'scope TEXT PRIMARY KEY, account TEXT, market TEXT, store TEXT)')
            db.execute('''CREATE TABLE IF NOT EXISTS history369(
                account TEXT NOT NULL, key TEXT NOT NULL, scope TEXT NOT NULL,
                rev INTEGER NOT NULL, value TEXT NOT NULL,
                PRIMARY KEY(account,key,rev))''')
            db.execute('''CREATE TABLE IF NOT EXISTS proofs369(
                account TEXT, key TEXT, rev INTEGER, digest TEXT NOT NULL,
                PRIMARY KEY(account,key,rev))''')
            db.execute('''CREATE TABLE IF NOT EXISTS heads369(
                account TEXT, key TEXT, scope TEXT, identity TEXT, rev INTEGER,
                start INTEGER, digest TEXT NOT NULL, PRIMARY KEY(account,key),
                UNIQUE(account,identity))''')

    def _binding(self, db, key, create=False):
        if not isinstance(key, str):
            raise ValueError('Некорректный ключ.')
        prefix, _, suffix = key.partition(':')
        parts = json.loads(suffix)
        _check(isinstance(parts, list) and len(parts) in (3,4) and
               all(isinstance(v,str) and v and v.strip()==v for v in parts))
        scope, market, store = parts[:3]
        if scope not in self._scopes:
            raise PermissionError('Нет доступа к магазину.')
        binding = (self._account, market, store)
        if create:
            db.execute('INSERT OR IGNORE INTO scopes209(scope,account,market,store) VALUES(?,?,?,?)',
                       (scope, *binding))
        if db.execute('SELECT account,market,store FROM scopes209 WHERE scope=?',
                      (scope,)).fetchone() != binding:
            raise PermissionError('Магазин не соответствует разрешённой области.')
        identity = _digest(prefix, parts)
        alias = db.execute('SELECT key FROM heads369 WHERE account=? AND identity=?',
                           (self._account,identity)).fetchone()
        _check(not alias or alias[0] == key)
        return scope, identity

    def _head(self, db, key, scope, identity):
        params = self._account, key
        head = db.execute('SELECT scope,identity,rev,start,digest FROM heads369 '
                          'WHERE account=? AND key=?', params).fetchone()
        last = db.execute('SELECT MAX(rev) FROM proofs369 WHERE account=? AND key=?', params).fetchone()[0]
        data = db.execute('SELECT MAX(rev) FROM history369 WHERE account=? AND key=?', params).fetchone()[0]
        if head is None:
            _check(last is None and data is None)
            return 0, 1
        saved, token, rev, start, digest = head
        _check(saved == scope and token == identity and type(rev) is int and type(start) is int
               and 1 <= start <= rev and last == rev and (data is None or type(data) is int and data <= rev)
               and digest == _digest(*params,scope,identity,rev,start))
        return rev, start

    def _verified(self, db, key, scope, start, end):
        rows = db.execute('''SELECT h.rev,h.scope,h.value,p.digest FROM history369 h
            LEFT JOIN proofs369 p USING(account,key,rev)
            WHERE h.account=? AND h.key=? AND h.rev BETWEEN ? AND ? ORDER BY h.rev''',
            (self._account,key,start,end))
        expected, value = start, None
        for rev, saved, value, digest in rows:
            _check(rev == expected and saved == scope and isinstance(value,str) and
                   digest == _digest(self._account,key,scope,rev,value))
            _check(_validate(key,value)[0] == scope)
            expected += 1
        _check(expected == end+1)
        return value

    def _append(self, db, key, value, scope, identity, rev, start):
        params = self._account, key, scope, rev, value
        db.execute('INSERT INTO history369(account,key,scope,rev,value) VALUES(?,?,?,?,?)', params)
        db.execute('INSERT INTO proofs369 VALUES(?,?,?,?)', (self._account,key,rev,_digest(*params)))
        head = self._account,key,scope,identity,rev,start
        db.execute('''INSERT INTO heads369 VALUES(?,?,?,?,?,?,?) ON CONFLICT(account,key)
            DO UPDATE SET rev=excluded.rev,start=excluded.start,digest=excluded.digest''',
            (*head,_digest(*head)))
        return rev

    def put(self, key: str, value: str) -> int:
        """Return the per-key revision. An exact retry does not append a row."""
        _validate(key, value)
        with closing(sqlite3.connect(self._path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            scope, token = self._binding(db,key,create=True)
            rev,start = self._head(db,key,scope,token)
            if rev and self._verified(db,key,scope,start,rev) == value:
                return rev
            return self._append(db,key,value,scope,token,rev+1,start)

    def recover(self, key: str, revision: int) -> int:
        """Explicitly append a verified prior value; keep the disputed history intact."""
        with closing(sqlite3.connect(self._path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            scope, token = self._binding(db,key)
            rev, start = self._head(db,key,scope,token)
            _check(type(revision) is int and 1 <= revision < rev)
            value = self._verified(db,key,scope,revision,revision)
            return self._append(db,key,value,scope,token,rev+1,rev+1)

    def read(self) -> dict[str, str]:
        result = {}
        if not self._scopes:
            return result
        with closing(sqlite3.connect(self._path)) as db:
            db.execute('BEGIN')
            rows = db.execute('''SELECT key,scope FROM heads369 WHERE account=?
                UNION SELECT key,scope FROM history369 WHERE account=?''',
                (self._account,self._account))
            for key, scope in rows:
                if scope not in self._scopes:
                    continue
                saved, token = self._binding(db,key)
                _check(saved == scope)
                rev,start = self._head(db,key,scope,token)
                result[key] = self._verified(db,key,scope,start,rev)
        return result

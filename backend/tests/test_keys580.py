"""Synthetic history keys; no application database or network."""
import asyncio
import json
import shutil
import subprocess
from hashlib import sha256

import pytest
from sqlalchemy import create_engine, text

from finance569.archive209 import canonical_key, restore209, save209
from finance569.check570 import scopes570
from finance569.migrate570 import migrate570
from finance569.pg570 import put570, restore570, revisions570, snapshot570, versions570
from finance569.session369 import Session369


UID = 'synthetic580'
SHOPS = [('Магазин/"\\😀', 'ozon', '580')]
SCOPE, = scopes570(UID, SHOPS)
PARTS = [SCOPE, 'ozon', SHOPS[0][0], '2026-01-01/2026-01-31']
RAW = 'owner239:' + json.dumps(PARTS)
JS = 'owner239:' + json.dumps(PARTS, ensure_ascii=False, separators=(',', ':'))
ALT = RAW.replace('/', r'\/').replace('ozon', r'\u006fzon')
A, B = '["1","0","0"]', '["2","0","0"]'


@pytest.mark.parametrize('kind', ['cost82', 'choice148', 'owner239', 'forecast87'])
def test_js_keys(kind):
    parts = PARTS[:3] if kind == 'cost82' else PARTS
    raw = json.dumps(parts, indent=2)
    expected = json.dumps(parts, ensure_ascii=False, separators=(',', ':'))
    if shutil.which('node'):
        actual = subprocess.check_output(
            ['node', '-e', 'process.stdout.write(JSON.stringify(JSON.parse(process.argv[1])))', raw],
            encoding='utf8')
        assert actual == expected
    assert canonical_key(kind + ':' + raw) == kind + ':' + expected


def test_archive(tmp_path):
    path = tmp_path / 'archive.sqlite'
    assert save209(path, UID, {RAW: A}) == 1
    with pytest.raises(ValueError):
        save209(path, UID, {RAW: A, JS: B})
    assert restore209(path, UID) == {RAW: A}


class LocalDB:
    """Run the actual selection and insertion SQL, adapting PostgreSQL-only expressions."""
    def __init__(self, conn):
        self.conn = conn
        self.locks = []
        conn.exec_driver_sql('''CREATE TABLE finance_history570 (
            uid TEXT, scope TEXT, digest TEXT, item_key TEXT, value TEXT, revision INTEGER,
            PRIMARY KEY(uid, scope, digest, revision))''')

    def seed(self, key):
        self.conn.exec_driver_sql('INSERT INTO finance_history570 VALUES (?,?,?,?,?,1)',
                                  (UID, SCOPE, sha256(key.encode()).hexdigest(), key, A))

    async def execute(self, stmt, params):
        sql = str(stmt)
        if 'pg_advisory_xact_lock' in sql:
            self.locks.append(params['lock'])
            return
        if 'ANY(' in sql:
            scope, = params['scopes']
            params = dict(params, visible=scope)
            sql = sql.replace('ANY(CAST(:scopes AS text[]))', ':visible')
            sql = sql.replace("integrity570=encode(sha256(convert_to(value,'UTF8')),'hex')", '1')
            return [(*row[:-1], bool(row[-1])) for row in self.conn.execute(text(sql), params)]
        return self.conn.execute(stmt, params)


@pytest.fixture
def db():
    with create_engine('sqlite://').begin() as conn:
        yield LocalDB(conn)


@pytest.mark.parametrize('legacy', [True, False])
def test_one_history(db, legacy):
    args = db, UID, SHOPS
    if legacy:
        db.seed(RAW)
    else:
        assert asyncio.run(put570(*args, RAW, A, 0)) == 1
    assert asyncio.run(put570(*args, JS, A, 0)) == 1
    with pytest.raises(RuntimeError):
        asyncio.run(put570(*args, ALT, B, 0))
    assert asyncio.run(put570(*args, ALT, B, 1)) == 2
    assert asyncio.run(restore570(*args, JS, 1, 2)) == 3
    history = asyncio.run(versions570(*args, RAW))
    assert history == [dict(value=v, revision=i) for i, v in enumerate([A, B, A], 1)]
    assert asyncio.run(snapshot570(*args)) == {JS: history[-1]}
    assert asyncio.run(revisions570(*args)) == {JS: 3}
    assert len(set(db.locks)) == 1
    assert db.conn.exec_driver_sql('SELECT DISTINCT item_key FROM finance_history570').all() == [
        (RAW if legacy else JS,)]


def test_split_fails_closed(db):
    db.seed(RAW)
    db.seed(JS)
    args = db, UID, SHOPS
    for fn, extra in [(snapshot570, ()), (revisions570, ()), (versions570, (ALT,)),
                      (put570, (JS, B, 1)), (restore570, (RAW, 1, 2))]:
        with pytest.raises(ValueError, match='Конфликт'):
            asyncio.run(fn(*args, *extra))
    assert db.conn.exec_driver_sql('SELECT count(*) FROM finance_history570').scalar_one() == 2


def test_import_verifies_raw_proofs_and_keeps_repeated_revision(db, tmp_path):
    path = tmp_path / 'history.sqlite'
    source = Session369(path, UID, {SCOPE})
    for v in (A, B, A):
        source.put(ALT, v)
    source.recover(ALT, 1)
    assert asyncio.run(migrate570(db, path, UID, SHOPS)) == 1
    assert asyncio.run(migrate570(db, path, UID, SHOPS)) == 0
    assert [r['value'] for r in asyncio.run(versions570(db, UID, SHOPS, JS))] == [A, B, A, A]

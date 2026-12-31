import json
import sqlite3

import pytest

from tasks.native_finance.archive253 import series


DAYS = [f'2026-01-{day:02d}/2026-01-{day:02d}' for day in range(1, 6)]


@pytest.fixture
def db():
    conn = sqlite3.connect(':memory:')
    conn.execute('CREATE TABLE trends_v1(channel TEXT, period TEXT, revision TEXT, payload TEXT, '
                 'PRIMARY KEY(channel, period))')
    yield conn
    conn.close()


def data(n):
    return dict(qty=n, sales=100*n, refunds=0, fee=3, delivery=4, ads=5, other=0, previous=0, current=0)


def item(n, sku='001', **changes):
    return {**dict(sku=sku, unit='шт', net=False, pair=[data(n), data(n+1)]), **changes}


def put(db, n, *items, channel='shop', **extra):
    window = dict(periods=DAYS[n:n+2], profitBasis=list(items), **extra)
    db.execute('INSERT OR REPLACE INTO trends_v1 VALUES(?,?,?,?)',
               (channel, DAYS[n+1], 'rev', json.dumps(window)))
    return dict(window, revision='rev')


def test_exact_sku_channel_order_and_overlap(db):
    put(db, 0, item(0), item(0, '1'), checks=['a', 'b'])
    put(db, 1, item(1, '1'), item(1), checks=['b', 'c'])
    latest = put(db, 2, item(2), item(2, '1'), checks=['c', 'd'])
    put(db, 3, item(99), channel='other')
    expected = [dict(period=DAYS[i], unit='шт', net=False, data=data(i)) for i in range(4)]
    writes = db.total_changes
    assert series(db, 'shop', latest) == {'001': expected, '1': expected}
    assert db.total_changes == writes
    assert series(db, 'other', latest) == {}
    assert series(db, 'shop', dict(latest, revision='old')) == {}


@pytest.mark.parametrize('older', [
    [], [item(1, '01')], [item(1, unit='ШТ')], [item(1, net=True)], [item(1, direct=True)],
    [item(1), item(1)], [item(1, pair=[data(1), dict(data(2), fee=99)])],
    [item(1, pair=[data(1), dict(data(2), refunds=False)])],
])
def test_stop_only_affected_sku_without_bridging(db, older):
    put(db, 0, item(0), item(0, 'B'))
    put(db, 1, *older, item(1, 'B'))
    latest = put(db, 2, item(2), item(2, 'B'))
    result = series(db, 'shop', latest)
    assert [p['period'] for p in result['001']] == DAYS[2:4]
    assert [p['period'] for p in result['B']] == DAYS[:4]


def test_missing_direct_duplicate_and_changed_latest(db):
    latest = put(db, 1, item(1), item(1), item(1, 'B', direct=True),
                 item(1, 'C', pair=[{}, data(2)]), item(1, 'D'))
    assert set(series(db, 'shop', latest)) == {'D'}
    assert series(db, 'shop', dict(latest, profitBasis=[item(9, 'D')])) == {}
    assert series(db, 'shop', None) == {}
    db.execute('DROP TABLE trends_v1')
    assert series(db, 'shop', latest) == {}


def test_period_gap_bad_anchor_and_malformed_history(db):
    put(db, 0, item(0))
    latest = put(db, 2, item(2), checks=['c', 'd'])
    assert len(series(db, 'shop', latest)['001']) == 2
    put(db, 1, item(1), checks=['b', 'wrong'])
    assert len(series(db, 'shop', latest)['001']) == 2
    db.execute("UPDATE trends_v1 SET payload='bad' WHERE period=?", (DAYS[2],))
    assert len(series(db, 'shop', latest)['001']) == 2
    for start in (DAYS[0], DAYS[3], '2026-01-02/2026-01-03', 'invalid'):
        assert series(db, 'shop', dict(latest, periods=[start, DAYS[3]])) == {}

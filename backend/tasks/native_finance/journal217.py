"""Full event snapshots for archived plans. The caller owns the transaction."""
import json

from .archive216 import history


_SCOPE = ("market", "store", "sku", "batch")
_REQUIRED = {*_SCOPE, "id", "kind", "amount", "ref"}


def _key(db, channel, plan):
    if not isinstance(plan, dict) or plan not in history(db, channel):
        raise ValueError("Plan not archived in this channel")
    return (channel, *(plan[field] for field in _SCOPE))


def replace(db, channel, plan, events):
    key = _key(db, channel, plan)
    if not isinstance(events, list):
        raise ValueError("Expected a full event list")
    for event in events:
        if not isinstance(event, dict) or not _REQUIRED.issubset(event):
            raise ValueError("Incomplete event")
        if any(event[field] != plan[field] for field in _SCOPE):
            raise ValueError("Event outside plan scope")

    # One snapshot keeps source order and repeated IDs intact for offset handling.
    payload = json.dumps(events, allow_nan=False)
    db.execute("""
        CREATE TABLE IF NOT EXISTS journal217 (
            channel NOT NULL, market TEXT NOT NULL, store TEXT NOT NULL,
            sku TEXT NOT NULL, batch TEXT NOT NULL, payload TEXT NOT NULL,
            PRIMARY KEY (channel, market, store, sku, batch)
        )
    """)
    db.execute("""
        INSERT INTO journal217 VALUES (?,?,?,?,?,?)
        ON CONFLICT(channel, market, store, sku, batch)
        DO UPDATE SET payload=excluded.payload
    """, (*key, payload))


def read(db, channel, plan, *, require_snapshot=False):
    key = _key(db, channel, plan)
    if not db.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='journal217'"
    ).fetchone():
        return None if require_snapshot else []
    row = db.execute("""
        SELECT payload FROM journal217
        WHERE channel=? AND market=? AND store=? AND sku=? AND batch=?
    """, key).fetchone()
    return json.loads(row[0]) if row else (None if require_snapshot else [])

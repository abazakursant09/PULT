"""Immutable plan archive. The caller owns the SQLite transaction."""
import json

from .freeze213 import _channel, _valid


def save(db, channel, plan) -> bool:
    if not _channel(channel) or not _valid(plan):
        return False
    if type(plan.get("qty")) is not int or plan["qty"] <= 0:
        return False
    if not isinstance(plan.get("label"), str) or not plan["label"].strip():
        return False
    try:
        payload = json.dumps(plan, sort_keys=True, allow_nan=False)
    except (TypeError, ValueError):
        return False
    key = (channel, plan["market"], plan["store"], plan["sku"], plan["batch"])
    db.execute("""
        CREATE TABLE IF NOT EXISTS archive216 (
            channel NOT NULL, market TEXT NOT NULL, store TEXT NOT NULL,
            sku TEXT NOT NULL, batch TEXT NOT NULL, payload TEXT NOT NULL,
            PRIMARY KEY (channel, market, store, sku, batch)
        )
    """)
    db.execute("INSERT OR IGNORE INTO archive216 VALUES (?,?,?,?,?,?)", (*key, payload))
    stored = db.execute("""
        SELECT payload FROM archive216
        WHERE channel=? AND market=? AND store=? AND sku=? AND batch=?
    """, key).fetchone()
    return stored is not None and stored[0] == payload


def history(db, channel) -> list[dict]:
    if not _channel(channel) or not db.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='archive216'"
    ).fetchone():
        return []
    return [json.loads(row[0]) for row in db.execute(
        "SELECT payload FROM archive216 WHERE channel=? ORDER BY rowid", (channel,)
    )]

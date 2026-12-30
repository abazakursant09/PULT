"""Immutable plan snapshots. The caller owns the SQLite transaction."""
import json
import sqlite3
from datetime import date


_KEY = ("market", "store", "sku", "batch")
_DATES = ("start", "deadline", "end")
_MONEY = ("forecast", "fee", "donor_loss")
_FIELDS = _KEY + ("decision",) + _DATES + _MONEY


def _text(value):
    return isinstance(value, str) and bool(value) and value.strip() == value


def _channel(value):
    return _text(value) or (type(value) is int and -(2**63) <= value < 2**63)


def _valid(plan):
    if not isinstance(plan, dict) or not all(_text(plan.get(k)) for k in _KEY + _DATES):
        return False
    if plan["market"] not in ("wildberries", "ozon", "yandex"):
        return False
    if plan.get("decision") not in ("move", "fast"):
        return False
    try:
        if any(date.fromisoformat(plan[k]).isoformat() != plan[k] for k in _DATES):
            return False
    except ValueError:
        return False
    return (plan["start"] <= plan["deadline"] <= plan["end"]
            and all(type(plan.get(k)) is int and plan[k] >= 0 for k in _MONEY)
            and plan["forecast"] > 0)


def _ensure(db):
    db.execute("""
        CREATE TABLE IF NOT EXISTS freeze213 (
            channel NOT NULL, market TEXT NOT NULL, store TEXT NOT NULL,
            sku TEXT NOT NULL, batch TEXT NOT NULL, snapshot TEXT NOT NULL,
            PRIMARY KEY (channel, market, store, sku, batch)
        )
    """)


def freeze(db: sqlite3.Connection, channel, plan) -> bool:
    if not _channel(channel) or not _valid(plan):
        return False
    key = (channel, *(plan[k] for k in _KEY))
    snapshot = json.dumps({k: plan[k] for k in _FIELDS})
    _ensure(db)
    db.execute("""
        INSERT INTO freeze213 (channel, market, store, sku, batch, snapshot)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (channel, market, store, sku, batch) DO NOTHING
    """, (*key, snapshot))
    row = db.execute("""
        SELECT snapshot FROM freeze213
        WHERE channel=? AND market=? AND store=? AND sku=? AND batch=?
    """, key).fetchone()
    return row[0] == snapshot


def plans(db: sqlite3.Connection, channel) -> list[dict]:
    if not _channel(channel):
        return []
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='freeze213'").fetchone():
        return []
    rows = db.execute("""
        SELECT snapshot FROM freeze213 WHERE channel=?
        ORDER BY market, store, sku, batch
    """, (channel,))
    return [json.loads(row[0]) for row in rows]

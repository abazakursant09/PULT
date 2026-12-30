"""Local journal for track208. Caller supplies a trusted, store-scoped channel.

The first valid plan fixes (channel, sku, batch). [] registers or reads it.
Later calls supply one or more full fact revisions, not incremental sales.
An outer transaction remains owned by the caller.
"""
import json

from .track208 import track


def _encode(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False,
                      separators=(",", ":"))


def journal(db, channel, plan, actuals) -> dict:
    if not isinstance(channel, str) or not channel or channel.strip() != channel:
        return dict(status="hold", reason="invalid_channel")
    check = track(plan, [])
    if check["reason"] != "missing_actual":
        return check
    if not isinstance(actuals, (list, tuple)):
        return dict(status="hold", reason="invalid_actual")
    try:
        frozen = _encode(plan)
    except (ValueError, TypeError):
        return dict(status="hold", reason="invalid_plan")

    db.execute("SAVEPOINT journal209_write")
    try:
        db.execute("""CREATE TABLE IF NOT EXISTS journal209 (
            channel TEXT NOT NULL, sku TEXT NOT NULL, batch TEXT NOT NULL,
            recommendation TEXT NOT NULL, facts TEXT NOT NULL,
            PRIMARY KEY(channel, sku, batch))""")
        result = _record(db, channel, plan, frozen, actuals)
    except BaseException:
        db.execute("ROLLBACK TO journal209_write")
        raise
    finally:
        db.execute("RELEASE journal209_write")
    return result


def _record(db, channel, plan, frozen, actuals):
    scope = db.execute("SELECT recommendation FROM journal209 WHERE channel=? LIMIT 1",
                       (channel,)).fetchone()
    if scope:
        bound = json.loads(scope[0])
        if any(bound[k] != plan[k] for k in ("market", "store")):
            return dict(status="hold", reason="channel_mismatch")
    key = channel, plan["sku"], plan["batch"]
    row = db.execute("""SELECT recommendation, facts FROM journal209
                        WHERE channel=? AND sku=? AND batch=?""", key).fetchone()
    if row and row[0] != frozen:
        return dict(status="hold", reason="plan_conflict")
    history = json.loads(row[1]) if row else []
    result = track(plan, history + list(actuals))
    if result["status"] != "ok" and (actuals or history):
        return result

    # Persist only track's evidence, never revenue, annotations or duplicate uploads.
    fields = ("market", "store", "sku", "batch", "start", "end", "qty",
              "complete", "revision", "net")
    previous_count = len(history)
    seen = {fact["revision"] for fact in history}
    for fact in actuals:
        if fact["revision"] not in seen:
            history.append({k: fact[k] for k in fields})
            seen.add(fact["revision"])
    if not row:
        db.execute("""INSERT INTO journal209(channel, sku, batch, recommendation, facts)
                      VALUES (?, ?, ?, ?, ?)""", (*key, frozen, _encode(history)))
    elif len(history) > previous_count:
        db.execute("""UPDATE journal209 SET facts=?
                      WHERE channel=? AND sku=? AND batch=?""", (_encode(history), *key))
    return result

"""Append-only PostgreSQL history. The caller owns the AsyncSession transaction."""
import json
from hashlib import sha256

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .archive209 import canonical_key
from .check570 import _bindings, check570, scopes570


async def init570(db: AsyncSession):
    from .integrity575 import SQL575
    await db.execute(text("SELECT pg_advisory_xact_lock(570, 0)"))
    await db.execute(text("""
        CREATE TABLE IF NOT EXISTS finance_history570 (
            uid text NOT NULL, scope text NOT NULL, digest text NOT NULL,
            item_key text NOT NULL, value text NOT NULL,
            revision bigint NOT NULL CHECK (revision > 0),
            PRIMARY KEY (uid, scope, digest, revision)
        )
    """))
    await db.execute(text(SQL575))


async def _resolve(db, uid, shops, key, *, lock=False):
    """Lock the logical identity, but continue a legacy chain under its original PK."""
    key = canonical_key(key)
    parts = json.loads(key.partition(':')[2])
    if tuple(parts[:3]) not in _bindings(uid, shops):
        raise ValueError('История магазина недоступна')
    digest = sha256(key.encode()).digest()
    if lock:
        token = int.from_bytes(digest[:8], 'big', signed=True)
        await db.execute(text("SELECT pg_advisory_xact_lock(CAST(:lock AS bigint))"),
                         {'lock': token})
    # Separate statement after the lock for READ COMMITTED. No payloads here.
    params = dict(uid=uid, scope=parts[0], digest=digest.hex(), key=key)
    rows = await db.execute(text("""
        SELECT DISTINCT item_key, digest FROM finance_history570
        WHERE uid=:uid AND scope=:scope
    """), params)
    found = False
    for raw, stored in rows:
        if canonical_key(raw) != key:
            continue
        if found or stored != sha256(raw.encode()).hexdigest():
            raise ValueError('Конфликт ключей финансовой истории')
        params.update(key=raw, digest=stored)
        found = True
    return params, found


def _number(n, minimum):
    if type(n) is not int or not minimum <= n <= 2**63 - 1:
        raise ValueError('Неверный номер версии')


_INTEGRITY = "integrity570=encode(sha256(convert_to(value,'UTF8')),'hex')"


async def _history(db, uid, shops, *, metadata=False, target=None):
    # One statement snapshot: never mix a checked head with a later source.
    scopes = scopes570(uid, shops)
    if not scopes:
        return {}
    projection = 'NULL' if metadata else 'value'
    # A single SKU update should not download every shop's entire history.
    predicate = 'AND (digest=:digest OR item_key=:key)' if target else ''
    params = dict(uid=uid, scopes=list(scopes))
    if target:
        params.update(digest=target['digest'], key=target['key'])
    rows = await db.execute(text(f"""
        SELECT scope, digest, item_key, {projection}, revision, {_INTEGRITY}
        FROM finance_history570
        WHERE uid=:uid AND scope = ANY(CAST(:scopes AS text[]))
        {predicate}
        ORDER BY scope, digest, revision
    """), params)
    result = {}
    spellings = {}
    for scope, digest, key, value, revision, valid in rows:
        _number(revision, 1)
        if valid is not True:
            raise ValueError('Нарушена целостность истории')
        identity = canonical_key(key)
        if spellings.setdefault(identity, key) != key:
            raise ValueError('Конфликт ключей финансовой истории')
        history = result.setdefault(identity, [])
        if revision != len(history) + 1:
            raise ValueError('Нарушена последовательность версий истории')
        if not isinstance(key, str) or digest != sha256(key.encode()).hexdigest():
            raise ValueError('Нарушена привязка ключа истории')
        parts = json.loads(key.partition(':')[2])
        if not isinstance(parts, list) or not parts or parts[0] != scope:
            raise ValueError('Нарушена привязка ключа истории')
        if not metadata:
            check570(uid, shops, key, value)
        history.append(dict(value=value, revision=revision))
    return result


async def snapshot570(db: AsyncSession, uid, shops) -> dict:
    histories = await _history(db, uid, shops)
    return {key: history[-1] for key, history in histories.items()}


async def revisions570(db: AsyncSession, uid, shops) -> dict[str, int]:
    """Poll visible heads without fetching or decoding historical values."""
    allowed = _bindings(uid, shops)
    if not allowed:
        return {}
    histories = await _history(db, uid, shops, metadata=True)
    result = {}
    for key, history in histories.items():
        prefix, _, suffix = key.partition(':')
        parts = json.loads(suffix)
        if (prefix not in ('cost82', 'owner239', 'choice148', 'forecast87')
                or not isinstance(parts, list) or len(parts) != (3 if prefix == 'cost82' else 4)
                or not all(isinstance(p, str) and p and p.strip() == p for p in parts)
                or tuple(parts[:3]) not in allowed):
            raise ValueError('Нарушена привязка ключа истории')
        result[key] = len(history)
    return result


async def versions570(db: AsyncSession, uid, shops, key) -> list:
    target, _ = await _resolve(db, uid, shops, key)
    result = (await _history(db, uid, shops, target=target)).get(canonical_key(key))
    if not result:
        raise ValueError('История ключа недоступна')
    return result


async def _append(db, uid, shops, key, value, expected, restore):
    _number(expected, 0)
    params, _ = await _resolve(db, uid, shops, key, lock=True)
    history = (await _history(db, uid, shops, target=params)).get(canonical_key(key), [])
    rev = len(history)
    current = history[-1]['value'] if history else None
    if restore is not None:
        if restore >= rev:
            raise ValueError('Выберите предыдущую версию')
        value = history[restore - 1]['value']
    if expected != rev:
        if expected == rev - 1 and current == value:
            return rev
        raise RuntimeError('История изменилась. Обновите данные и повторите.')
    if restore is None and current == value:
        return rev
    _number(rev + 1, 1)
    saved = await db.execute(text("""
        INSERT INTO finance_history570 (uid, scope, digest, item_key, value, revision)
        VALUES (:uid, :scope, :digest, :key, :value, :revision)
        ON CONFLICT DO NOTHING RETURNING revision
    """), dict(params, value=value, revision=rev + 1))
    if saved.scalar_one_or_none() is None:
        raise RuntimeError('Конфликт версий истории')
    return rev + 1


async def put570(db: AsyncSession, uid, shops, key, value, expected) -> int:
    check570(uid, shops, key, value)
    return await _append(db, uid, shops, key, value, expected, None)


async def restore570(db: AsyncSession, uid, shops, key, revision, expected) -> int:
    _number(revision, 1)
    return await _append(db, uid, shops, key, None, expected, revision)

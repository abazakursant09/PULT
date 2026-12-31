"""Rollback-only integrity checks for a disposable synthetic PostgreSQL 16 factory."""
import json
from uuid import uuid4

from sqlalchemy import text

from finance569.check570 import scopes570
from finance569.pg570 import (
    init570, put570, restore570, revisions570, snapshot570, versions570,
)


async def verify575(factory):
    uid = f"synthetic575-{uuid4().hex}"
    shops = [("synthetic", "ozon", "7100")]
    scope, = scopes570(uid, shops)
    parts = [scope, "ozon", "synthetic", "2024-01-01/2024-01-01"]
    key = "owner239:" + json.dumps(parts, ensure_ascii=False, separators=(",", ":"))
    legacy = "owner239:" + json.dumps(parts)
    values = [f'["{n}","0","0"]' for n in range(1, 5)]
    history = []

    async with factory() as db:
        args = db, uid, shops

        async def healthy():
            assert await snapshot570(*args) == {key: history[-1]}
            assert await versions570(*args, key) == history
            assert await versions570(*args, legacy) == history
            assert await revisions570(*args) == {key: len(history)}

        async def rejected(case):
            for fn, extra in (
                (snapshot570, ()),
                (versions570, (key,)),
                (versions570, (legacy,)),
                (restore570, (key, 1, 3)),
                (put570, (key, values[3], 3)),
                (revisions570, ()),
            ):
                try:
                    await fn(*args, *extra)
                except ValueError:
                    continue
                raise AssertionError(f"{case}: {fn.__name__} accepted corrupt history")

        await db.begin()
        try:
            await init570(db)
            for expected, value in enumerate(values[:3]):
                revision = await put570(*args, legacy, value, expected)
                assert revision == expected + 1
                history.append(dict(value=value, revision=revision))
            await healthy()

            # Change only the payload, leaving the original integrity text intact.
            params = dict(uid=uid, key=key)
            update = text("""
                UPDATE finance_history570 SET value=:value
                WHERE uid=:uid AND item_key=:key AND revision=3
                RETURNING integrity570
            """)
            tag = (await db.execute(update, dict(params, value=values[3]))).scalar_one()
            assert isinstance(tag, str) and tag
            await init570(db)
            await rejected("valid payload substitution")
            repaired = await db.execute(update, dict(params, value=values[2]))
            assert repaired.scalar_one() == tag
            await healthy()

            # Keep both the restore source and head intact; only revision 2 is missing.
            point = await db.begin_nested()
            try:
                removed = await db.execute(text("""
                    DELETE FROM finance_history570
                    WHERE uid=:uid AND item_key=:key AND revision=2
                    RETURNING revision
                """), params)
                assert removed.scalar_one() == 2
                await rejected("revision gap")
            finally:
                await point.rollback()
            await healthy()

            restored = await restore570(*args, legacy, 1, 3)
            assert restored == 4
            history.append(dict(value=values[0], revision=4))
            saved = await put570(*args, key, values[3], 4)
            assert saved == 5
            history.append(dict(value=values[3], revision=5))
            await healthy()
        finally:
            await db.rollback()

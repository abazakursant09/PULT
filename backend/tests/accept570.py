"""Synthetic acceptance checks. Supply an isolated disposable PostgreSQL factory."""
import asyncio
import json
from uuid import uuid4

from hashlib import sha256
from finance569.pg570 import init570, put570, restore570, revisions570, snapshot570, versions570


async def verify570(factory):
    owner, other = str(uuid4()), str(uuid4())
    shops = [(str(uuid4()), "ozon", "7100")]

    async def call(fn, *args):
        async with factory() as db:
            async with db.begin():
                return await fn(db, *args)

    async def rejects(error, fn, *args):
        try:
            await call(fn, *args)
        except error:
            return
        raise AssertionError(f"{fn.__name__}: expected {error.__name__}")

    await call(init570)

    def key_for(uid):
        channel = sha256(json.dumps([uid, *shops[0]]).encode()).hexdigest()
        scope = sha256(("cost-v1:" + channel).encode()).hexdigest()
        return "owner239:" + json.dumps([scope, "ozon", shops[0][0], "2026-05-01/2026-05-31"],
                                        ensure_ascii=False, separators=(",", ":"))

    key, second = key_for(owner), key_for(other)
    legacy = "owner239:" + json.dumps(json.loads(key.partition(":")[2]))
    args = owner, shops, key
    values = [f'["{n}","120,50","15"]' for n in (0, 10, 20, 30, 40)]

    async def race(expected, choices):
        ready = asyncio.Event()

        async def writer(alias, value):
            async with factory() as db:
                async with db.begin():
                    await ready.wait()
                    return await put570(db, owner, shops, alias, value, expected)

        tasks = [asyncio.create_task(writer(alias, v)) for alias, v in zip((key, legacy), choices, strict=True)]
        await asyncio.sleep(0)
        ready.set()
        results = await asyncio.gather(*tasks, return_exceptions=True)
        assert results.count(expected + 1) == 1, results
        assert sum(isinstance(r, RuntimeError) for r in results) == 1, results
        winner = choices[results.index(expected + 1)]
        assert await call(put570, *args, winner, expected) == expected + 1
        assert await call(put570, *args, winner, expected + 1) == expected + 1
        return winner

    assert await call(snapshot570, owner, shops) == {}
    first = await race(0, values[:2])
    latest = await race(1, values[2:4])
    await call(init570)
    assert await call(snapshot570, owner, shops) == {key: dict(value=latest, revision=2)}
    assert await call(snapshot570, other, shops) == {}
    assert await call(put570, other, shops, second, values[4], 0) == 1

    changed = [(shops[0][0], "ozon", "7200")]
    assert await call(snapshot570, owner, changed) == {}
    assert await call(snapshot570, owner, []) == {}
    for denied in [(other, shops, key), (owner, shops, second), (owner, [], key),
                   (owner, changed, key), (owner, shops, key.replace("ozon", "wildberries"))]:
        await rejects(ValueError, put570, *denied, values[4], 0)
        await rejects(ValueError, versions570, *denied)
        await rejects(ValueError, restore570, *denied, 1, 2)

    await rejects(RuntimeError, restore570, *args, 1, 1)
    await rejects(ValueError, restore570, *args, 99, 2)
    assert await call(restore570, *args, 1, 2) == 3
    assert await call(restore570, *args, 1, 2) == 3
    await rejects(RuntimeError, put570, *args, values[4], 2)

    async with factory() as db:
        assert await put570(db, *args, values[4], 3) == 4
        await db.rollback()

    await call(init570)
    history = [dict(value=v, revision=i) for i, v in enumerate([first, latest, first], 1)]
    assert await call(versions570, *args) == history
    assert await call(versions570, owner, shops, legacy) == history
    assert await call(revisions570, owner, shops) == {key: 3}
    assert await call(snapshot570, owner, shops) == {key: history[-1]}
    assert await call(snapshot570, other, shops) == {second: dict(value=values[4], revision=1)}

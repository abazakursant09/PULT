"""Synthetic PostgreSQL checks. Supply an isolated, disposable session factory."""
import asyncio
import json
from datetime import date, timedelta
from uuid import uuid4

from finance569.check570 import scopes570
from finance569.pg570 import init570, put570, restore570, revisions570, snapshot570, versions570


async def verify_multi(factory):
    shops = [('synthetic', 'ozon', '7100')]
    run = uuid4().hex
    a, b = f'multi571-a-{run}', f'multi571-b-{run}'

    def keys(uid, index):
        scope, = scopes570(uid, shops)
        day = date(2024, 1, 1) + timedelta(days=index)
        parts = [scope, 'ozon', 'synthetic', f'{day}/{day}']
        js = 'owner239:' + json.dumps(parts, ensure_ascii=False, separators=(',', ':'))
        return js, 'owner239:' + json.dumps(parts)

    async def call(fn, *args):
        # Never share a session or hold the advisory lock while awaiting a peer.
        async with factory() as db:
            async with db.begin():
                return await fn(db, *args)

    async def denied(fn, *args):
        try:
            await call(fn, *args)
        except ValueError:
            return
        raise AssertionError(f'{fn.__name__}: разрешён чужой ключ')

    async def bulk(uid, marker):
        expected = {}
        async with factory() as db:
            async with db.begin():
                for i in range(1, 106):
                    k, legacy = keys(uid, i)
                    value = json.dumps([marker, str(i), '0'])
                    revision = await put570(db, uid, shops, legacy, value, 0)
                    assert revision == 1
                    expected[k] = dict(value=value, revision=1)
        return expected

    await call(init570)
    left, right = await asyncio.gather(bulk(a, '1'), bulk(b, '2'))
    assert len(left) == len(right) == 105 and left.keys().isdisjoint(right)
    assert await call(snapshot570, a, shops) == left
    assert await call(snapshot570, b, shops) == right
    assert await call(snapshot570, a, []) == {}
    assert await call(snapshot570, a, [('synthetic', 'ozon', '7101')]) == {}

    k, legacy = keys(a, 0)
    initial, first, second = ('["0","0","0"]', '["1","0","0"]', '["2","0","0"]')
    created = await asyncio.gather(*(call(put570, a, shops, alias, initial, 0) for alias in (k, legacy)))
    assert created == [1, 1]
    assert await call(put570, a, shops, k, initial, 1) == 1
    original = dict(value=initial, revision=1)
    assert await call(versions570, a, shops, k) == [original]

    results = await asyncio.gather(
        call(put570, a, shops, k, first, 1),
        call(put570, a, shops, legacy, second, 1),
        return_exceptions=True,
    )
    assert results.count(2) == 1 and type(results[1 - results.index(2)]) is RuntimeError, results
    winner = (first, second)[results.index(2)]
    updated = dict(value=winner, revision=2)
    assert await call(put570, a, shops, k, winner, 1) == 2
    assert await call(versions570, a, shops, k) == [original, updated]
    await denied(versions570, b, shops, k)
    await denied(put570, b, shops, k, initial, 0)
    await denied(restore570, b, shops, k, 1, 2)
    assert await call(restore570, a, shops, k, 1, 2) == 3
    restored = dict(value=initial, revision=3)
    assert await call(versions570, a, shops, k) == [original, updated, restored]
    left[k] = restored
    assert await call(revisions570, a, shops) == {name: row['revision'] for name, row in left.items()}
    assert await call(snapshot570, a, shops) == left
    assert await call(snapshot570, b, shops) == right

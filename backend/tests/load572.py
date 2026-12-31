"""Synthetic load probe. Supply a disposable PostgreSQL async session factory."""
import asyncio
import json
from datetime import date, timedelta
from time import perf_counter
from uuid import uuid4

from finance569.check570 import scopes570
from finance569.pg570 import init570, put570, revisions570, snapshot570, versions570


async def verify_load(factory):
    shops = [('synthetic', 'ozon', '7100')]
    run = uuid4().hex
    sellers = [f'load572-{run}-{i}' for i in range(8)]
    timings = {}

    async def call(fn, *args):
        # Independent transaction per request, including the competing writes.
        async with factory() as db:
            async with db.begin():
                return await fn(db, *args)

    async def phase(name, jobs):
        start = perf_counter()
        results = await asyncio.gather(*jobs, return_exceptions=True)
        timings[name + '_ms'] = round((perf_counter() - start) * 1000, 2)
        for result in results:
            if isinstance(result, BaseException):
                raise result
        return results

    async def populate(uid, marker):
        scope, = scopes570(uid, shops)
        expected = {}
        for i in range(100):
            day = date(2026, 1, 1) + timedelta(days=i)
            parts = [scope, 'ozon', 'synthetic', f'{day}/{day}']
            key = 'owner239:' + json.dumps(parts, ensure_ascii=False, separators=(',', ':'))
            legacy = 'owner239:' + json.dumps(parts)
            value = json.dumps([str(marker), str(i), '0'])
            rev = await call(put570, uid, shops, legacy, value, 0)
            assert rev == 1
            expected[key] = dict(value=value, revision=1)
        return expected

    async def isolation(i):
        uid = sellers[i]
        foreign = next(iter(records[(i + 1) % len(sellers)]))
        for fn, args in ((versions570, (foreign,)), (put570, (foreign, '["0","0","0"]', 0))):
            try:
                await call(fn, uid, shops, *args)
            except ValueError:
                continue
            raise AssertionError(f'{fn.__name__}: разрешён чужой ключ')
        revoked = [('synthetic', 'ozon', '7101')]
        assert await call(revisions570, uid, revoked) == {}
        assert await call(snapshot570, uid, []) == {}

    async def race(i):
        uid = sellers[i]
        key, original = next(iter(records[i].items()))
        choices = ('["21","1","0"]', '["22","1","0"]')
        results = await asyncio.gather(
            *(call(put570, uid, shops, key, value, 1) for value in choices),
            return_exceptions=True,
        )
        assert results.count(2) == 1, results
        winner = results.index(2)
        assert type(results[1 - winner]) is RuntimeError, results
        saved = dict(value=choices[winner], revision=2)
        retry = await call(put570, uid, shops, key, saved['value'], 1)
        assert retry == 2
        assert await call(versions570, uid, shops, key) == [original, saved]
        records[i][key] = saved

    await call(init570)
    started = perf_counter()
    records = await phase('write', (populate(uid, i + 1) for i, uid in enumerate(sellers)))
    assert all(len(rows) == 100 for rows in records)
    assert len({key for rows in records for key in rows}) == 800
    # Four pairs at once: never more than eight concurrent transactions.
    for offset in (0, 4):
        await phase(f'race_{offset // 4 + 1}', (race(i) for i in range(offset, offset + 4)))
    await phase('isolation', (isolation(i) for i in range(len(sellers))))
    snapshots = await phase('snapshot', (call(snapshot570, uid, shops) for uid in sellers))
    revisions = await phase('revisions', (call(revisions570, uid, shops) for uid in sellers))
    assert snapshots == records
    assert revisions == [{k: row['revision'] for k, row in rows.items()} for rows in records]
    metrics = dict(sellers=8, keys_per_seller=100, keys=800, conflicts=8, retries=8,
                   total_ms=round((perf_counter() - started) * 1000, 2), **timings)
    print('load572', json.dumps(metrics, sort_keys=True))
    return metrics

"""Full Alembic rehearsal for the fresh, private pg570.launch cluster only."""
import asyncio
from hashlib import sha256
import os
from pathlib import Path
import re
import subprocess
import sys


_ROOT = Path(__file__).resolve().parents[2]
_HEAD = 'fhi1a2b3c4d01'
_PARENT = 'ejp1a2b3c4d01'


def _require(ok, message):
    if not ok:
        raise RuntimeError(message)


def _target():
    url = os.environ.get('DATABASE_URL', '')
    match = re.fullmatch(r'postgresql[+]asyncpg://test570:([a-f0-9]{56})@127[.]0[.]0[.]1:([0-9]{4,5})/postgres', url)
    _require(os.environ.get('PG570') == '1' and os.environ.get('APP_ENV') == 'test'
             and match and 1024 <= int(match[2]) <= 65535,
             'Разрешён только учебный кластер pg570.')
    return url, match[1], int(match[2])


def _run(*args):
    url, _, _ = _target()
    env = {k: v for k, v in os.environ.items()
           if not k.startswith(('PG', 'ALEMBIC_', 'DATABASE_'))}
    env.update(PG570='1', DATABASE_URL=url, ALEMBIC_DATABASE_URL=url,
               PGSSLMODE='disable', PGGSSENCMODE='disable')
    try:
        result = subprocess.run([sys.executable, '-B', *args], cwd=_ROOT / 'backend',
                                env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                stderr=subprocess.DEVNULL, timeout=180, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise RuntimeError('Не удалось запустить проверку миграций.') from None
    _require(result.returncode == 0, 'Ошибка проверки миграций: ' + args[-1])


async def _exercise():
    import asyncpg

    _, password, port = _target()
    db = await asyncpg.connect(host='127.0.0.1', port=port, database='postgres',
                               user='test570', password=password, ssl=False,
                               timeout=8, command_timeout=20)
    try:
        location = await db.fetchval("""
            SELECT current_setting('data_directory')
            WHERE current_database()='postgres' AND current_user='test570'
              AND inet_server_addr()='127.0.0.1'::inet AND inet_server_port()=$1
              AND NOT pg_is_in_recovery()
        """, port)
        _require(location, 'Не удалось подтвердить учебную БД.')
        pg = Path(location).resolve(strict=True)
        _require(pg.name == 'pg' and pg.parent.name.startswith('synthetic570-')
                 and pg.parent.parent == _ROOT / 'output', 'Неверный каталог кластера.')
        _require(not await db.fetchval("SELECT EXISTS (SELECT FROM pg_class WHERE "
                                       "relnamespace='public'::regnamespace)"),
                 'Для миграций нужна пустая БД.')

        def migrate(action, revision):
            _run('-m', 'alembic', '-c', 'alembic.ini', action, revision)

        async def verify(archived, expected):
            version = _PARENT if archived else _HEAD
            versions = await db.fetch('SELECT version_num FROM public.alembic_version')
            _require([r[0] for r in versions] == [version], 'Неожиданная ревизия Alembic.')
            live, archive = 'finance_history570', 'finance_history570_archive'
            table, absent = (archive, live) if archived else (live, archive)
            _require(await db.fetchval('SELECT to_regclass($1) IS NULL', 'public.' + absent),
                     'Обнаружена вторая таблица истории.')
            rows = await db.fetch(f'SELECT uid,scope,digest,item_key,value,revision '
                                  f'FROM public.{table} ORDER BY revision')
            _require([tuple(r) for r in rows] == expected, 'Не совпадают версии истории.')
            if not archived:
                checks = await db.fetch('SELECT value,integrity570 FROM public.finance_history570')
                _require(all(sha256(v.encode()).hexdigest() == h for v,h in checks),
                         'Не совпадают контрольные суммы истории.')

        migrate('upgrade', 'head')
        await verify(False, [])
        scope = sha256(b'synthetic572').hexdigest()
        key = f'cost82:["{scope}","ozon","one","001"]'
        digest = sha256(key.encode()).hexdigest()
        rows = [('synthetic572', scope, digest, key, value, revision)
                for revision, value in enumerate(('["100","0"]', '["125","0"]'), 1)]
        await db.executemany('INSERT INTO public.finance_history570 '
                             '(uid,scope,digest,item_key,value,revision) VALUES ($1,$2,$3,$4,$5,$6)', rows)
        await verify(False, rows)
        migrate('downgrade', _PARENT)
        try:
            await verify(True, rows)
        finally:
            migrate('upgrade', 'head')
        await verify(False, rows)
    finally:
        await db.close()


def verify_migrations():
    """Run before other tests, including when the launcher already has an event loop."""
    _run(str(Path(__file__).resolve()), '--verify572')


if __name__ == '__main__' and sys.argv[1:] == ['--verify572']:
    asyncio.run(_exercise())

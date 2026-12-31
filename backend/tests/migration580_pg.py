"""Seed the actual fhh schema and exercise fhi before any runtime bootstrap."""
import json
import os
import re
import subprocess
import sys
from hashlib import sha256
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker

from finance569.check570 import scopes570
from finance569.pg570 import put570, versions570


FHH = "fhh1a2b3c4d01"
FHI = "fhi1a2b3c4d01"


async def verify_migration580(engine):
    """Only called with the fresh, OID-verified CI service database."""
    url = engine.url
    if not (
        __debug__ and os.environ.get("APP_ENV") == "test"
        and os.environ.get("GITHUB_ACTIONS") == "true"
        and url.drivername == "postgresql+asyncpg" and not url.query
        and url.host == "127.0.0.1" and url.port == 5432
        and url.username == url.database
        and re.fullmatch(r"finance580_[0-9a-f]{24}", url.database or "")
    ):
        raise RuntimeError("Expected disposable finance580 CI database")
    await _exercise580(engine)


async def _exercise580(engine):
    url = engine.url

    def upgrade(revision):
        # Alembic's env.py starts its own event loop.
        subprocess.run(
            [sys.executable, "-B", "-m", "alembic", "upgrade", revision],
            cwd=Path(__file__).resolve().parents[1],
            env=dict(os.environ, ALEMBIC_DATABASE_URL=url.render_as_string(hide_password=False)),
            check=True,
        )

    uid = "synthetic580"
    shops = [("synthetic", "ozon", "7100")]
    scope, = scopes570(uid, shops)
    key = "owner239:" + json.dumps([scope, "ozon", "synthetic", "2026-05-01/2026-05-31"])
    digest = sha256(key.encode()).hexdigest()
    values = ['["10","120,50","15"]', '["20","120,50","15"]', '["30","120,50","15"]']
    version = text("SELECT version_num FROM alembic_version")
    column = text("""
        SELECT is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'finance_history570'
          AND column_name = 'integrity570'
    """)

    upgrade(FHH)
    async with engine.begin() as conn:
        assert (await conn.execute(version)).scalar_one() == FHH
        assert (await conn.execute(column)).all() == []
        await conn.execute(text("""
            INSERT INTO finance_history570 (uid, scope, digest, item_key, revision, value)
            VALUES (:uid, :scope, :digest, :key, :revision, :value)
        """), [
            dict(uid=uid, scope=scope, digest=digest, key=key, revision=i, value=value)
            for i, value in enumerate(values[:2], 1)
        ])

    upgrade(FHI)
    factory = async_sessionmaker(engine)

    async def verify_history(db, count):
        rows = await db.execute(text("""
            SELECT uid, scope, digest, item_key, revision, value, integrity570
            FROM finance_history570 ORDER BY revision
        """))
        assert rows.all() == [
            (uid, scope, digest, key, i, value, sha256(value.encode()).hexdigest())
            for i, value in enumerate(values[:count], 1)
        ]
        assert await versions570(db, uid, shops, key) == [
            dict(revision=i, value=value) for i, value in enumerate(values[:count], 1)
        ]

    async with factory.begin() as db:
        assert (await db.execute(version)).scalar_one() == FHI
        assert (await db.execute(column)).scalar_one() == "NO"
        await verify_history(db, 2)
        revision = await put570(db, uid, shops, key, values[2], 2)
        assert revision == 3

    async with factory() as db:
        await verify_history(db, 3)
    print("Finance PG16: fhh -> fhi backfill and committed append verified")

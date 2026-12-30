"""Exercise the individual migration on the freshly created private test cluster."""
from pathlib import Path
import runpy
from sqlalchemy import text
from alembic.migration import MigrationContext
from alembic.operations import Operations


def exercise(conn):
    assert conn.engine.url.host=='127.0.0.1' and conn.engine.url.username=='test570'
    paths=list(Path('backend/alembic/versions').glob('fhh1a2b3c4d01_*.py'))
    assert len(paths)==1,paths
    revision=runpy.run_path(str(paths[0]))
    integrity=runpy.run_path(str(next(paths[0].parent.glob('fhi1a2b3c4d01_*.py'))))
    def records():
        return list(conn.execute(text('SELECT * FROM finance_history570 ORDER BY uid,scope,digest,revision')))
    def exists():
        return conn.scalar(text("select to_regclass('finance_history570') IS NOT NULL"))
    with Operations.context(MigrationContext.configure(conn)):
        if not exists():revision['upgrade']()
        integrity['upgrade']()
        before=records()
        integrity['downgrade']()
        revision['downgrade']()
        assert not exists()
        revision['upgrade']()
        integrity['upgrade']()
        assert before==records()
        print('PASS 571 upgrade/rollback/upgrade',revision['revision'],len(before),flush=True)


async def cycle(engine):
    async with engine.begin() as conn:
        await conn.run_sync(exercise)


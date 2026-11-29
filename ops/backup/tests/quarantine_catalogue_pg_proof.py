"""Native synthetic PostgreSQL 16 proof. Runs only in an ephemeral Docker cluster."""
import asyncio
from contextlib import asynccontextmanager
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.parse import quote
import uuid

import asyncpg

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from ops.backup import erasure_journal as journal, erasure_quarantine_replay as replay
from ops.backup.erasure_anchor import SQLiteAnchor
from ops.backup.erasure_quarantine_catalogue import CATALOGUE, FIXTURE_CATALOGUE_SHA256
from ops.backup.erasure_replay_fence import ReplayFenceAnchor
from ops.backup.erasure_replay_reconciliation import AttemptLog

PG = "postgres:16-alpine@sha256:57c72fd2a128e416c7fcc499958864df5301e940bca0a56f58fddf30ffc07777"
A = "11111111-1111-4111-8111-111111111111"
B = "22222222-2222-4222-8222-222222222222"
CURRENT = "33333333-3333-4333-8333-333333333333"


def run(*args, payload=None, limit=90, cwd=ROOT, env=None):
    return subprocess.run(args, input=payload, stdout=subprocess.PIPE, check=True,
                          timeout=limit, cwd=cwd, env=env).stdout


class LocalWitness:
    """Real durable anchor; peer-UID transport is separately covered by native CI."""
    def __init__(self, anchor): self.anchor = anchor
    def require_held(self, receipt): self.anchor.require_held(receipt)
    def start_once(self, receipt): self.anchor.start_once(receipt)


class BeforeCommitProbe:
    def __init__(self, target, maintenance, competitor):
        self.target, self.maintenance, self.competitor = target, maintenance, competitor
        self.blocked = False

    def __getattr__(self, name): return getattr(self.target, name)

    @asynccontextmanager
    async def transaction(self, **options):
        async with self.target.transaction(**options):
            yield
            guard_pid = self.maintenance.get_server_pid()
            await self.maintenance.close()
            for _ in range(30):
                if not await self.competitor.fetchval("SELECT EXISTS(SELECT FROM pg_locks WHERE pid=$1)", guard_pid):
                    break
                await asyncio.sleep(0.05)
            else:
                raise AssertionError("maintenance lock did not disappear")
            try:
                async with self.competitor.transaction():
                    await self.competitor.execute("SET LOCAL lock_timeout='400ms'")
                    await self.competitor.execute("ALTER DATABASE pult_rollback_fixture ALLOW_CONNECTIONS true")
                    raise AssertionError("reopen was not blocked by replay transaction")
            except asyncpg.PostgresError as exc:
                if exc.sqlstate != "55P03":
                    raise
                self.blocked = True


async def prove(container, socket, work):
    async def connect(db="postgres"):
        return await asyncpg.connect(database=db,host=str(socket),user="postgres",ssl=False,timeout=12,
                                     command_timeout=20)

    admin = None
    for _ in range(75):
        try:
            admin = await connect()
            break
        except (OSError, asyncpg.PostgresError):
            await asyncio.sleep(.4)
    assert admin is not None
    try:
        await admin.execute("CREATE DATABASE pult_trusted_source TEMPLATE template0")
        env = os.environ | {"ALEMBIC_DATABASE_URL":
            "postgresql+asyncpg://postgres@/pult_trusted_source?host="+quote(str(socket),safe="")}
        run(sys.executable, "-m", "alembic", "upgrade", replay.SCHEMA, limit=130, cwd=ROOT/"backend", env=env)
        source=await connect("pult_trusted_source")
        try:
            revisions=await source.fetch("SELECT version_num FROM public.alembic_version")
            assert [row[0] for row in revisions]==[replay.SCHEMA]
        finally:
            await source.close()
        archive = run("docker","exec",container,"pg_dump","-U","postgres","--schema-only","-Fc","pult_trusted_source")

        async def prepare(name):
            # Names supplied by fixed synthetic test cases only.
            await admin.execute(f"CREATE DATABASE {name} TEMPLATE template0")
            run("docker","exec","-i",container,"pg_restore","--exit-on-error","--no-owner",
                "--no-privileges","-U","postgres","-d",name,payload=archive)
            return await connect(name)

        reference = await prepare("pult_catalogue_reference")
        try:
            await reference.execute("SET search_path=pg_catalog,public,pg_temp")
            value = await reference.fetchval(CATALOGUE)
            assert hashlib.sha256(value.encode()).hexdigest() == FIXTURE_CATALOGUE_SHA256
        finally:
            await reference.close()

        cluster = await admin.fetchval("SELECT system_identifier::text FROM pg_control_system()")
        intent = journal.Event(str(uuid.uuid4()), CURRENT, "intent")
        complete = journal.Event(intent.purge_id, CURRENT, "complete")
        snapshot = journal._append(journal._append(journal.empty(replay.SCOPE),intent),complete)
        authority = replay.Authority(snapshot.head,CURRENT,A,B,cluster,FIXTURE_CATALOGUE_SHA256)
        replay.UnixReplayFenceClient = LocalWitness
        for fault in ("extra_object","replica_role","guard_disconnect"):
            target = await prepare(replay.DATABASE)
            maint = await connect()
            try:
                await target.execute("INSERT INTO public.alembic_version(version_num) VALUES($1)",revisions[0][0])
                await target.executemany("INSERT INTO public.users(id,email,name,hashed_password) VALUES($1,$2,'Synthetic','dummy')",
                                         [(A,"a@example.invalid"),(B,"b@example.invalid")])
                if fault == "extra_object":
                    await target.execute("CREATE SCHEMA synthetic_extra; CREATE MATERIALIZED VIEW synthetic_extra.saved AS SELECT 1 v")
                if fault == "replica_role":
                    await target.execute("SET SESSION session_replication_role=replica")
                await admin.execute("ALTER DATABASE pult_rollback_fixture ALLOW_CONNECTIONS false")
                oid = await target.fetchval("SELECT oid::text FROM pg_database WHERE datname=current_database()")
                pins = dict(scope=replay.SCOPE,generation=str(uuid.uuid4()),location="synthetic://quarantine-ci")
                private = work/fault
                private.mkdir(mode=0o700)
                state = private/"witness.sqlite"
                SQLiteAnchor(state,**pins).create(snapshot.head)
                witness = ReplayFenceAnchor(state,**pins)
                witness.install_empty_fence()
                operation = str(uuid.uuid4())
                receipt = witness.reserve(witness.load(),operation,replay.replay_binding(authority,oid))
                attempts = AttemptLog(private)
                probe = BeforeCommitProbe(target,maint,admin)
                try:
                    result = await replay.replay_with_fence(probe if fault=="guard_disconnect" else target,
                        snapshot.encode(),authority,database_oid=oid,operation_id=operation,receipt=receipt,
                        custodian=LocalWitness(witness),attempts=attempts,maintenance=maint)
                except replay.ReplayBlocked as exc:
                    expected = {"extra_object":"unreviewed_fixture_catalogue","replica_role":"unreviewed_database_behavior"}
                    assert str(exc) == expected[fault]
                    assert await target.fetchval("SELECT count(*) FROM public.users")==2
                else:
                    assert fault == "guard_disconnect" and probe.blocked
                    assert result == "REPLAYED_IN_QUARANTINE_MAINTENANCE_LOST_NO_RELEASE"
                    assert await target.fetchval("SELECT array_agg(id ORDER BY id) FROM public.users")==[B]
                    assert await admin.fetchval("SELECT pg_xact_status($1::text::xid8)",attempts.read(operation).xid)=="committed"
                assert await admin.fetchval("SELECT NOT datallowconn FROM pg_database WHERE oid=$1::text::oid",oid)
            finally:
                await maint.close()
                await target.close()
            await admin.execute("DROP DATABASE pult_rollback_fixture")
    finally:
        await admin.close()


def main():
    if not sys.platform.startswith("linux") or not __debug__:
        raise SystemExit("native Linux proof required")
    name = "pult-quarantine-ci-"+uuid.uuid4().hex
    with tempfile.TemporaryDirectory(prefix="pult-qpg-") as temp:
        work = Path(temp)
        sock = work/"sock"
        sock.mkdir(mode=0o777)
        sock.chmod(0o777)
        container = run("docker","run","--rm","-d","--network","none","--name",name,
                        "-e","POSTGRES_HOST_AUTH_METHOD=trust","--mount",
                        f"type=bind,src={sock},dst=/pult-proof-socket",PG,
                        "postgres","-c","listen_addresses=","-c",
                        "unix_socket_directories=/var/run/postgresql,/pult-proof-socket").strip().decode()
        assert len(container)==64 and all(ch in "0123456789abcdef" for ch in container)
        try:
            for _ in range(50):
                if run("docker","exec",container,"cat","/proc/1/comm",limit=5).strip()==b"postgres":
                    break
                time.sleep(.25)
            else:
                raise AssertionError("final synthetic postmaster did not start")
            asyncio.run(prove(container,sock,work))
        finally:
            try:
                run("docker","stop","--time","5",container,limit=30)
            except subprocess.CalledProcessError:
                run("docker","rm","-fv",container,limit=30)
    print("PASS_PINNED_CATALOGUE_AND_NATIVE_POSTGRES_COMMIT_GUARD")


if __name__ == "__main__":
    main()

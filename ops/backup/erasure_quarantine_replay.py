"""Offline operator replay stage for the reviewed synthetic account shape.

No restore admission, cloud integration, connection opening or production
purge. The caller already holds the sole local PostgreSQL connection; new
connections must have been disabled by the quarantine owner before replay.
"""
from dataclasses import dataclass
import asyncio
import hashlib
import re
from uuid import UUID

from ops.backup.erasure_custodian import UnixAnchoredJournal
from ops.backup.erasure_journal import Head, JournalError, canonical, decode
from ops.backup.erasure_quarantine_catalogue import CATALOGUE, FIXTURE_CATALOGUE_SHA256
from ops.backup.erasure_replay_fence import Reservation
from ops.backup.erasure_replay_fence_ipc import UnixReplayFenceClient

SCOPE = "synthetic_quarantine_replay_v1"
DATABASE = "pult_rollback_fixture"
SCHEMA = "acl1a2b3c4d01"
MAX_FIXTURE_ROWS = 256

OWNERS = {
    "users": "id=$1",
    "workspaces": "owner_user_id=$1",
    "marketplace_accounts": ("workspace_id IN "
                             "(SELECT id FROM workspaces WHERE owner_user_id=$1)"),
    "marketplace_stores": ("marketplace_account_id IN (SELECT a.id FROM marketplace_accounts a "
                           "JOIN workspaces w ON a.workspace_id=w.id WHERE w.owner_user_id=$1)"),
    "imported_finance_rows": "user_id=$1",
    "decisions": "user_id=$1",
}
TABLE_NAMES = re.compile(r"[a-z][a-z0-9_]{0,62}\Z")


class ReplayBlocked(RuntimeError):
    """Only non-sensitive static reason codes are exposed."""


def require(condition, reason):
    if not condition:
        raise ReplayBlocked(reason)


class CurrentCustodianHead:
    """Only current observations; no journal writer credential or mutation API."""

    def __init__(self, socket_path, *, custodian_uid, generation, location):
        self._client = UnixAnchoredJournal(socket_path, custodian_uid=custodian_uid,
                                          scope=SCOPE, generation=generation, location=location,
                                          writer=None)

    async def require_exact(self, head):
        try:
            outcome = await asyncio.to_thread(self._client.observe, current=True)
        except (JournalError, OSError, ValueError):
            raise ReplayBlocked("custodian_current_unavailable") from None
        require(outcome.status == "OBSERVED_ONLY" and type(outcome.observed) is Head,
                "custodian_current_unavailable")
        require(outcome.observed == head, "custodian_current_head_mismatch")


def uuid4(value):
    if type(value) is not str:
        return False
    try:
        parsed = UUID(value)
    except ValueError:
        return False
    return str(parsed) == value and parsed.version == 4


@dataclass(frozen=True, repr=False)
class Authority:
    """Inputs pinned by the synthetic fixture authority, outside backup/DB."""
    head: Head
    subject_id: str
    account_id: str
    protected_account_id: str
    cluster_id: str
    catalogue_digest: str

    def __post_init__(self):
        require(type(self.head) is Head and
                all(uuid4(x) for x in (self.subject_id, self.account_id, self.protected_account_id)) and
                len({self.subject_id, self.account_id, self.protected_account_id}) == 3 and
                type(self.cluster_id) is str and bool(re.fullmatch(r"[1-9][0-9]{0,19}", self.cluster_id)) and
                type(self.catalogue_digest) is str and re.fullmatch(r"[a-f0-9]{64}",self.catalogue_digest),
                "invalid_fixture_authority")


def validate_history(body, authority):
    require(type(authority) is Authority, "invalid_fixture_authority")
    history = decode(body, SCOPE)
    history.require_floor(authority.head)
    require(history.head == authority.head and len(history.events) == 2, "not_exact_completed_head")
    intent, completion = history.events
    require(intent["phase"] == "intent" and completion["phase"] == "complete" and
            intent["purge_id"] == completion["purge_id"] and
            intent["subject_id"] == completion["subject_id"] == authority.subject_id,
            "subject_not_authorized")


FENCE = """
SELECT current_database()=$1 AND current_setting('listen_addresses')=''
 AND inet_server_addr() IS NULL AND NOT pg_is_in_recovery()
 AND (SELECT system_identifier::text FROM pg_control_system())=$2
 AND (SELECT NOT datallowconn FROM pg_database WHERE datname=current_database())
 AND NOT EXISTS (SELECT 1 FROM pg_stat_activity
    WHERE datname=current_database() AND pid<>pg_backend_pid())
"""
TABLES = "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename"
CATALOGUE_LOCK = "LOCK TABLE pg_catalog.pg_database IN SHARE MODE NOWAIT"
SYSTEM_SEARCH_PATH = "SET LOCAL search_path=pg_catalog,pg_temp"
FIXTURE_SEARCH_PATH = "SET LOCAL search_path=pg_catalog,public,pg_temp"
MAINTENANCE = """
SELECT CASE WHEN pg_catalog.current_database()='postgres' AND pg_catalog.current_setting('listen_addresses')=''
 AND pg_catalog.inet_server_addr() IS NULL AND NOT pg_catalog.pg_is_in_recovery()
 AND (SELECT system_identifier::text FROM pg_catalog.pg_control_system())=$1
 AND EXISTS (SELECT FROM pg_catalog.pg_database WHERE datname=$2 AND oid::text=$3 AND NOT datallowconn)
 AND EXISTS (SELECT FROM pg_catalog.pg_locks WHERE pid=pg_catalog.pg_backend_pid() AND locktype='relation'
  AND database=0 AND relation='pg_catalog.pg_database'::regclass AND granted AND mode='ShareLock')
 THEN pg_catalog.pg_backend_pid() END
"""
MAINTENANCE_HELD = """
SELECT EXISTS (SELECT FROM pg_catalog.pg_locks l JOIN pg_catalog.pg_stat_activity a USING(pid)
 WHERE l.pid=$1 AND l.pid<>pg_catalog.pg_backend_pid() AND l.locktype='relation' AND l.database=0
 AND l.relation='pg_catalog.pg_database'::regclass AND l.granted AND l.mode='ShareLock'
 AND a.datname='postgres')
"""
CONFLICT = """
SELECT EXISTS(
 SELECT 1 FROM imported_finance_rows f
 LEFT JOIN marketplace_stores s ON s.id=f.marketplace_store_id
 LEFT JOIN marketplace_accounts sa ON sa.id=s.marketplace_account_id
 LEFT JOIN workspaces sw ON sw.id=sa.workspace_id
 LEFT JOIN marketplace_accounts fa ON fa.id=f.marketplace_account_id
 LEFT JOIN workspaces fw ON fw.id=fa.workspace_id
 WHERE (f.user_id=$1 AND
         (f.product_id IS NOT NULL OR sw.owner_user_id IS DISTINCT FROM $1
          OR fw.owner_user_id IS DISTINCT FROM $1 OR sa.id IS DISTINCT FROM fa.id))
    OR (f.user_id IS DISTINCT FROM $1 AND (sw.owner_user_id=$1 OR fw.owner_user_id=$1))
)
"""


async def _digest_protected(conn, tables, account_id):
    result = hashlib.sha256()
    for table in tables:
        predicate = OWNERS.get(table)
        if predicate:
            condition, args = f"WHERE ({predicate}) IS NOT TRUE", (account_id,)
        else:
            condition, args = "", ()
        data = await conn.fetchval(
            f'SELECT COALESCE(jsonb_agg(row_value ORDER BY row_value::text COLLATE "C")::text, \'[]\') '
            f'FROM (SELECT to_jsonb(t) AS row_value FROM public."{table}" t {condition}) rows', *args)
        require(len(data) <= 1024 * 1024, "fixture_payload_too_large")
        result.update(table.encode() + b"\0" + data.encode() + b"\0")
    return result.digest()


async def replay_quarantined(conn, journal_body, authority, *, custodian):
    """Validate the current journal without opening a database transaction."""
    require(type(custodian) is CurrentCustodianHead, "independent_custodian_required")
    require(type(authority) is Authority, "invalid_fixture_authority")
    await custodian.require_exact(authority.head)
    validate_history(journal_body,authority)
    return "VALIDATED_CURRENT_JOURNAL_ONLY"


def replay_binding(authority, database_oid):
    require(type(authority) is Authority and type(database_oid) is str
            and bool(re.fullmatch(r"[1-9][0-9]{0,9}",database_oid)), "invalid_replay_target")
    return hashlib.sha256(canonical({
        "scope":SCOPE, "operation":"quarantined-erasure-replay-v1", "schema":SCHEMA,
        "cluster":authority.cluster_id, "database":DATABASE, "database_oid":database_oid,
        "subject":authority.subject_id, "account":authority.account_id,
        "protected":authority.protected_account_id,
        "catalogue":authority.catalogue_digest,
    })).hexdigest()


async def replay_with_fence(conn,journal_body,authority,*,database_oid,operation_id,receipt,custodian,
                            attempts,maintenance):
    """Replay on a dedicated connection with a mandatory durable XID receipt."""
    from ops.backup.erasure_replay_reconciliation import AttemptLog, XID, _attempt

    expected = replay_binding(authority,database_oid)
    require(type(custodian) is UnixReplayFenceClient and type(receipt) is Reservation,
            "durable_fence_required")
    require(uuid4(operation_id) and (receipt.token,receipt.head,receipt.binding)==(
            operation_id,authority.head,expected),"fence_target_or_operation_mismatch")
    require(authority.catalogue_digest==FIXTURE_CATALOGUE_SHA256,"unreviewed_fixture_catalogue_pin")
    require(type(attempts) is AttemptLog,"private_attempt_log_required")
    await asyncio.to_thread(attempts.ensure_unused,operation_id)

    async def verify():
        try:
            await asyncio.to_thread(custodian.require_held,receipt)
        except (JournalError,OSError,ValueError):
            raise ReplayBlocked("durable_fence_unconfirmed") from None

    async def start_once():
        try:
            await asyncio.to_thread(custodian.start_once,receipt)
        except (JournalError,OSError,ValueError):
            raise ReplayBlocked("replay_start_unconfirmed_review_only") from None

    async def before_commit(held):
        xid=await held.fetchval("SELECT pg_current_xact_id()::text")
        require(type(xid) is str and XID.fullmatch(xid),"transaction_identity_unavailable")
        await asyncio.to_thread(attempts.record,_attempt(authority,database_oid,operation_id,receipt,xid))

    await verify()
    validate_history(journal_body,authority)
    require(not conn.is_in_transaction(),"operator_requires_top_level_transaction")
    require(maintenance is not conn and not maintenance.is_in_transaction(),"independent_maintenance_required")
    confirmed = None
    try:
        async with maintenance.transaction(isolation="read_committed"):
            await maintenance.execute(SYSTEM_SEARCH_PATH)
            # Check the cluster before touching its shared catalogue; verify the
            # closed target at READ COMMITTED only after acquiring the lock.
            require(await maintenance.fetchval("SELECT current_database()='postgres' AND "
                "current_setting('listen_addresses')='' AND inet_server_addr() IS NULL AND NOT pg_is_in_recovery() "
                "AND (SELECT system_identifier::text FROM pg_control_system())=$1",authority.cluster_id),
                "independent_maintenance_required")
            await maintenance.execute(CATALOGUE_LOCK)
            guard_pid=await maintenance.fetchval(MAINTENANCE,authority.cluster_id,DATABASE,database_oid)
            require(type(guard_pid) is int and guard_pid>0,"maintenance_quarantine_unconfirmed")
            await start_once()
            confirmed=await _apply(conn,authority,verify,database_oid=database_oid,guard_pid=guard_pid,
                                   before_commit=before_commit)
    except Exception:
        if confirmed is None:
            raise  # includes ambiguous replay COMMIT; the durable receipt is required
        return "REPLAYED_IN_QUARANTINE_MAINTENANCE_LOST_NO_RELEASE"
    return confirmed


async def _apply(conn,authority,verify,*,database_oid,guard_pid,before_commit):
    require(not conn.is_in_transaction(),"operator_requires_top_level_transaction")
    account = authority.account_id
    async with conn.transaction(isolation="serializable"):
        await conn.execute(FIXTURE_SEARCH_PATH)
        # The second lock survives connection loss of the maintenance session
        # or loss of the COMMIT acknowledgement. PostgreSQL releases it only
        # when this top-level transaction actually commits or rolls back.
        await conn.execute(CATALOGUE_LOCK)
        require(await conn.fetchval(MAINTENANCE_HELD,guard_pid),"maintenance_quarantine_unconfirmed")
        require(await conn.fetchval(FENCE, DATABASE, authority.cluster_id), "offline_quarantine_required")
        require(await conn.fetchval("SELECT oid::text FROM pg_database WHERE datname=current_database()")
                == database_oid, "database_oid_mismatch")
        require(await conn.fetchval("SELECT version_num FROM public.alembic_version") == SCHEMA,
                "unreviewed_schema")
        tables = [row["tablename"] for row in await conn.fetch(TABLES)]
        require(len(tables) <= 200 and set(OWNERS).issubset(tables)
                and all(TABLE_NAMES.fullmatch(table) for table in tables), "unreviewed_table_catalogue")
        names = ",".join(f'ONLY public."{table}"' for table in tables)
        await conn.execute(f"LOCK TABLE {names} IN SHARE ROW EXCLUSIVE MODE")
        catalogue=await conn.fetchval(CATALOGUE)
        require(type(catalogue) is str and len(catalogue)<=2**20 and
                hashlib.sha256(catalogue.encode()).hexdigest()==authority.catalogue_digest,
                "unreviewed_fixture_catalogue")
        require(not await conn.fetchval("""
            SELECT current_setting('session_replication_role')<>'origin'
            OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE n.nspname='public' AND (c.relkind IN ('f','p') OR c.relrowsecurity))
            OR EXISTS (SELECT FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
              JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE n.nspname='public' AND NOT t.tgisinternal AND t.tgenabled<>'D')
            OR EXISTS (SELECT FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
              JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE n.nspname='public' AND t.tgisinternal AND t.tgenabled<>'O')
            OR EXISTS (SELECT FROM pg_rewrite r JOIN pg_class c ON c.oid=r.ev_class
              JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE n.nspname='public' AND r.ev_type IN ('2','3','4') AND r.ev_enabled<>'D')
            OR EXISTS (SELECT FROM pg_inherits i JOIN pg_class c ON c.oid IN (i.inhrelid,i.inhparent)
                       WHERE c.relnamespace='public'::regnamespace)
            OR EXISTS (SELECT FROM pg_constraint k JOIN pg_class child ON child.oid=k.conrelid
                       JOIN pg_class parent ON parent.oid=k.confrelid WHERE k.contype='f'
                       AND (child.relnamespace='public'::regnamespace) <>
                           (parent.relnamespace='public'::regnamespace))
        """), "unreviewed_database_behavior")
        for table in tables:
            size = await conn.fetchval(
                f'SELECT count(*) FROM (SELECT 1 FROM public."{table}" LIMIT {MAX_FIXTURE_ROWS+1}) bounded')
            require(size <= MAX_FIXTURE_ROWS, "fixture_too_large")
            if table not in OWNERS and table != "alembic_version":
                require(size == 0, "unmapped_data_present")
        users = {r["id"] for r in await conn.fetch("SELECT id FROM public.users")}
        require(users in ({authority.protected_account_id}, {account, authority.protected_account_id}),
                "unexpected_fixture_accounts")
        require(not await conn.fetchval(CONFLICT, account), "conflicting_owner_paths")
        protected = await _digest_protected(conn, tables, account)
        # Children before parents; all queries are fixed ownership predicates.
        for table in ("imported_finance_rows", "decisions", "marketplace_stores",
                      "marketplace_accounts", "workspaces", "users"):
            await conn.execute(f'DELETE FROM ONLY public."{table}" WHERE {OWNERS[table]}', account)
        for table, predicate in OWNERS.items():
            require(not await conn.fetchval(f'SELECT EXISTS(SELECT 1 FROM public."{table}" WHERE {predicate})',
                                            account), "fixture_replay_residue")
        require(await _digest_protected(conn, tables, account) == protected, "protected_data_changed")
        require(await conn.fetchval(FENCE, DATABASE, authority.cluster_id), "offline_quarantine_lost")
        # A late observable head change aborts this transaction. This is not a lease
        # across the PostgreSQL commit boundary and never authorizes DB release.
        await verify()
        await before_commit(conn)
    return "REPLAYED_IN_QUARANTINE_NO_RELEASE"

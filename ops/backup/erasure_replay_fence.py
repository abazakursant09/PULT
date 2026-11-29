"""Durable one-way synthetic replay guard. Never releases a database or a fence."""
import sqlite3
import re
from dataclasses import dataclass, field

from ops.backup.erasure_anchor import AnchorError, Custodian, SQLiteAnchor
from ops.backup.erasure_journal import Head, _uuid

SCOPE = "synthetic_quarantine_replay_v1"
_TABLE = """CREATE TABLE replay_fence (
 id INTEGER PRIMARY KEY CHECK(id=1), token TEXT NOT NULL, seq INTEGER NOT NULL,
 digest TEXT NOT NULL, revision INTEGER NOT NULL, binding TEXT NOT NULL)"""
_STARTED = "CREATE TABLE replay_started (id INTEGER PRIMARY KEY CHECK(id=1))"
_TRIGGERS = {
    f"replay_freeze_{table}_{operation.lower()}": (
        f"CREATE TRIGGER replay_freeze_{table}_{operation.lower()} BEFORE {operation} ON {table} "
        "WHEN EXISTS (SELECT 1 FROM replay_fence WHERE id=1) "
        "BEGIN SELECT RAISE(ABORT,'replay fence active'); END")
    for table in ("anchor", "attempts") for operation in ("INSERT", "UPDATE", "DELETE")
}
_TRIGGERS.update({
    f"replay_fence_immutable_{operation.lower()}":
        f"CREATE TRIGGER replay_fence_immutable_{operation.lower()} BEFORE {operation} ON replay_fence "
        "BEGIN SELECT RAISE(ABORT,'release protocol not installed'); END"
    for operation in ("UPDATE", "DELETE")
})
_TRIGGERS["replay_fence_immutable_insert"] = (
    "CREATE TRIGGER replay_fence_immutable_insert BEFORE INSERT ON replay_fence "
    "WHEN EXISTS (SELECT 1 FROM replay_fence) "
    "BEGIN SELECT RAISE(ABORT,'release protocol not installed'); END")
_TRIGGERS.update({
    f"replay_started_immutable_{operation.lower()}": (
        f"CREATE TRIGGER replay_started_immutable_{operation.lower()} BEFORE {operation} ON replay_started "
        "BEGIN SELECT RAISE(ABORT,'replay start is permanent'); END")
    for operation in ("UPDATE", "DELETE")
})
_TRIGGERS["replay_started_insert"] = (
    "CREATE TRIGGER replay_started_insert BEFORE INSERT ON replay_started "
    "WHEN NOT EXISTS (SELECT 1 FROM replay_fence WHERE id=1) OR EXISTS (SELECT 1 FROM replay_started) "
    "BEGIN SELECT RAISE(ABORT,'replay start requires an unused fence'); END")
_CATALOG = "SELECT type,name FROM sqlite_schema WHERE type IN ('table','view','trigger')"
_EXTENSION = {("table", "replay_fence"), ("table", "replay_started")} | {
    ("trigger", name) for name in _TRIGGERS}
_BASE = {("table", "anchor"), ("table", "attempts")}
_EXTENSION_NAMES = tuple(sorted(name for _,name in _EXTENSION))


class _LegacyCatalogView:
    """Project only the base catalogue, after checking the real schema at the caller."""

    def __init__(self,conn):
        self.conn=conn

    def execute(self,statement):
        if statement==_CATALOG:
            parameter_slots=",".join("?" for _ in _EXTENSION_NAMES)
            return self.conn.execute(statement+" AND name NOT IN ("+parameter_slots+")",_EXTENSION_NAMES)
        return self.conn.execute(statement)


@dataclass(frozen=True)
class Reservation:
    token: str = field(repr=False)
    head: Head
    revision: int
    binding: str = field(repr=False)

    def __post_init__(self):
        _uuid(self.token)
        if (type(self.head) is not Head or type(self.revision) is not int or self.revision < 0
                or type(self.binding) is not str or not re.fullmatch(r"[a-f0-9]{64}",self.binding)):
            raise AnchorError("invalid replay fence receipt")


class ReplayFenceAnchor(SQLiteAnchor):
    """Synthetic opt-in schema. Legacy anchor readers block rather than downgrade."""

    def __init__(self, path, *, scope, generation, location):
        if scope != SCOPE:
            raise AnchorError("replay fence is synthetic only")
        super().__init__(path, scope=scope, generation=generation, location=location)

    def create(self, trusted_bootstrap):
        raise AnchorError("use explicit synthetic upgrade")

    def install_empty_fence(self):
        """Trusted operator step, in the same SQLite transaction as schema verification."""
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE")
            state = SQLiteAnchor(self._path, scope=self.scope,
                                 generation=self.generation, location=self.location)._load(conn)
            if state.pending is not None:
                raise AnchorError("pending writer prevents fence installation")
            conn.execute(_TABLE)
            conn.execute(_STARTED)
            for statement in _TRIGGERS.values():
                conn.execute(statement)
            conn.execute("COMMIT")
        self.load()

    def _load(self, conn):
        if not conn.in_transaction or {tuple(row) for row in conn.execute(_CATALOG)} != _BASE | _EXTENSION:
            raise AnchorError("unsupported custodian objects")
        definitions = dict(conn.execute(
            "SELECT name,sql FROM sqlite_schema WHERE type='trigger' OR name IN ('replay_fence','replay_started')"))
        if definitions != dict(_TRIGGERS, replay_fence=_TABLE, replay_started=_STARTED):
            raise AnchorError("replay fence schema mismatch")
        parent = super()._load(_LegacyCatalogView(conn))
        row = conn.execute("SELECT * FROM replay_fence").fetchone()
        if row is not None:
            stored=Reservation(row["token"], Head(row["seq"],row["digest"]), row["revision"],row["binding"])
            if row["id"] != 1 or stored.head != parent.head or (
                    stored.revision != parent.revision or parent.pending is not None):
                raise AnchorError("replay fence state mismatch")
        started = conn.execute("SELECT id FROM replay_started").fetchall()
        if started and (row is None or [entry[0] for entry in started] != [1]):
            raise AnchorError("replay start state mismatch")
        return parent

    def reserve(self, state, token, binding):
        receipt=Reservation(token,state.head,state.revision,binding)
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if self._load(conn) != state or state.pending is not None:
                raise AnchorError("journal head changed or pending")
            if conn.execute("SELECT 1 FROM replay_fence").fetchone():
                raise AnchorError("replay fence already held; operator review required")
            try:
                conn.execute("INSERT INTO replay_fence VALUES(1,?,?,?,?,?)",
                             (token, state.head.sequence, state.head.digest, state.revision,binding))
                conn.execute("COMMIT")
            except (sqlite3.Error, OSError):
                raise AnchorError("fence result uncertain; do not retry") from None
        return self.require_held(receipt)

    def require_held(self, expected):
        if type(expected) is not Reservation:
            raise AnchorError("exact fence receipt required")
        with self._connection() as conn:
            conn.execute("BEGIN")
            self._load(conn)
            self._require_exact(conn, expected)
            return expected

    @staticmethod
    def _require_exact(conn, expected):
        row = conn.execute("SELECT * FROM replay_fence").fetchone()
        if row is None or (row["token"], row["seq"], row["digest"], row["revision"], row["binding"]) != (
                expected.token, expected.head.sequence, expected.head.digest, expected.revision, expected.binding):
            raise AnchorError("replay fence receipt mismatch")

    def start_once(self, expected):
        """Persist a non-reusable start; never turn a repeated request into success."""
        if type(expected) is not Reservation:
            raise AnchorError("exact fence receipt required")
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._load(conn)
            self._require_exact(conn, expected)
            if conn.execute("SELECT 1 FROM replay_started").fetchone():
                raise AnchorError("replay already started; operator review required")
            conn.execute("INSERT INTO replay_started VALUES(1)")
            conn.execute("COMMIT")
        return expected


class FencedReplayCustodian:
    def __init__(self, anchor, reader):
        if type(anchor) is not ReplayFenceAnchor:
            raise AnchorError("fence-aware custodian state required")
        self._anchor = anchor
        self._custodian = Custodian(anchor, reader)

    @property
    def scope(self):
        return self._anchor.scope

    @property
    def location(self):
        return self._anchor.location

    def reserve(self, expected_head, token, binding):
        current = self._custodian.current()
        if type(expected_head) is not Head or expected_head != current.head:
            raise AnchorError("replay head is not current")
        return self._anchor.reserve(current, token, binding)

    def require_held(self, receipt):
        return self._anchor.require_held(receipt)

    def start_once(self, receipt):
        return self._anchor.start_once(receipt)

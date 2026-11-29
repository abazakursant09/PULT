"""Offline replay contract; native closed PostgreSQL proof is a separate gate."""
import asyncio
from contextlib import asynccontextmanager
from dataclasses import replace
import hashlib
from pathlib import Path
import sys

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
try:
    from ops.backup import erasure_journal as journal
    from ops.backup import erasure_quarantine_replay as replay
finally:
    sys.path.remove(str(ROOT))

SUBJECT = "11111111-1111-4111-8111-111111111111"
PURGE = "22222222-2222-4222-8222-222222222222"
ACCOUNT = "33333333-3333-4333-8333-333333333333"
PROTECTED = "44444444-4444-4444-8444-444444444444"
CATALOGUE_TEXT = '[["schema", "public"]]'


@pytest.fixture
def fixture_history():
    prefix = journal._append(journal.empty(replay.SCOPE), journal.Event(PURGE, SUBJECT, "intent"))
    complete = journal._append(prefix, journal.Event(PURGE, SUBJECT, "complete"))
    return prefix, complete, replay.Authority(complete.head, SUBJECT, ACCOUNT, PROTECTED, "123",
                                               hashlib.sha256(CATALOGUE_TEXT.encode()).hexdigest())


def test_exact_completed_head(fixture_history):
    prefix, complete, pin = fixture_history
    replay.validate_history(complete.encode(), pin)
    with pytest.raises(journal.JournalError, match="rollback"):
        replay.validate_history(prefix.encode(), pin)
    with pytest.raises(replay.ReplayBlocked, match="not_exact_completed_head"):
        replay.validate_history(prefix.encode(), replace(pin, head=prefix.head))
    with pytest.raises(replay.ReplayBlocked, match="subject_not_authorized"):
        replay.validate_history(complete.encode(), replace(pin, subject_id=PROTECTED,
                                                           protected_account_id=SUBJECT))


def test_wrong_scope_and_equal_account_fail(fixture_history):
    _, _, pin = fixture_history
    with pytest.raises(journal.JournalError, match="envelope"):
        replay.validate_history(journal.empty("other_scope").encode(), pin)
    with pytest.raises(replay.ReplayBlocked, match="invalid_fixture_authority"):
        replace(pin, account_id=PROTECTED)


def reader(monkeypatch, *observations):
    class Client:
        def __init__(self, *args, **kwargs):
            assert kwargs["scope"] == replay.SCOPE and kwargs["writer"] is None

        def observe(self, *, current):
            assert current is True
            value = next(outcomes)
            if isinstance(value, Exception):
                raise value
            return value

    outcomes = iter(observations)
    monkeypatch.setattr(replay, "UnixAnchoredJournal", Client)
    return replay.CurrentCustodianHead("/fixture.sock", custodian_uid=62521,
                                       generation=SUBJECT, location="synthetic://replay")


def test_no_database_access_on_bad_history(fixture_history, monkeypatch):
    prefix, _, pin = fixture_history
    with pytest.raises(journal.JournalError):
        asyncio.run(replay.replay_quarantined(None, prefix.encode(), pin,
                    custodian=reader(monkeypatch, journal.Outcome("OBSERVED_ONLY", pin.head))))


def fenced_call(pin,monkeypatch,tmp_path,client):
    from ops.backup.erasure_replay_reconciliation import AttemptLog
    token="55555555-5555-4555-8555-555555555555"
    monkeypatch.setattr(replay,"UnixReplayFenceClient",type(client))
    monkeypatch.setattr(replay,"FIXTURE_CATALOGUE_SHA256",pin.catalogue_digest)
    monkeypatch.setattr(AttemptLog,"ensure_unused",lambda *_: None)
    return dict(database_oid="42",operation_id=token,
                receipt=replay.Reservation(token,pin.head,0,replay.replay_binding(pin,"42")),
                custodian=client,attempts=AttemptLog(tmp_path),maintenance=Maintenance())


class Maintenance:
    def is_in_transaction(self): return False

    @asynccontextmanager
    async def transaction(self,*,isolation):
        assert isolation=="read_committed"
        yield

    async def execute(self,stmt):
        assert stmt in (replay.SYSTEM_SEARCH_PATH,replay.CATALOGUE_LOCK)

    async def fetchval(self,stmt,*args):
        if stmt==replay.MAINTENANCE:
            assert args==("123",replay.DATABASE,"42")
            return 73
        assert args==("123",)
        return True


class Witness:
    def require_held(self,supplied): pass
    def start_once(self,supplied): pass


def test_observe_validates_without_database(fixture_history,monkeypatch):
    _,complete,pin=fixture_history
    assert asyncio.run(replay.replay_quarantined(None,complete.encode(),pin,
        custodian=reader(monkeypatch,journal.Outcome("OBSERVED_ONLY",pin.head))))=="VALIDATED_CURRENT_JOURNAL_ONLY"


def test_missing_quarantine_never_attempts_a_delete(fixture_history, monkeypatch, tmp_path):
    _, complete, pin = fixture_history

    class Connection:
        def is_in_transaction(self): return False

        @asynccontextmanager
        async def transaction(self, *, isolation):
            assert isolation == "serializable"
            yield

        async def fetchval(self, stmt, *args):
            if stmt==replay.MAINTENANCE_HELD:
                return args==(73,)
            assert stmt == replay.FENCE and args == (replay.DATABASE, pin.cluster_id)
            return False

        async def execute(self, stmt):
            assert stmt in (replay.CATALOGUE_LOCK,replay.FIXTURE_SEARCH_PATH)

    with pytest.raises(replay.ReplayBlocked, match="offline_quarantine_required"):
        asyncio.run(replay.replay_with_fence(Connection(),complete.encode(),pin,
                    **fenced_call(pin,monkeypatch,tmp_path,Witness())))


def test_nested_transaction_is_rejected_before_start(fixture_history,monkeypatch,tmp_path):
    _,complete,pin=fixture_history
    class Nested:
        def is_in_transaction(self): return True
    class NeverStart(Witness):
        def start_once(self,supplied): raise AssertionError("nested transaction consumed start")
    with pytest.raises(replay.ReplayBlocked,match="operator_requires_top_level_transaction"):
        asyncio.run(replay.replay_with_fence(Nested(),complete.encode(),pin,
                    **fenced_call(pin,monkeypatch,tmp_path,NeverStart())))


def test_unreviewed_catalogue_pin_cannot_authorize_replay(fixture_history,monkeypatch,tmp_path):
    _,complete,pin=fixture_history
    options=fenced_call(pin,monkeypatch,tmp_path,Witness())
    monkeypatch.setattr(replay,"FIXTURE_CATALOGUE_SHA256","0"*64)
    with pytest.raises(replay.ReplayBlocked,match="unreviewed_fixture_catalogue_pin"):
        asyncio.run(replay.replay_with_fence(None,complete.encode(),pin,**options))


@pytest.mark.parametrize("mode,reason", [
    ("advanced", "custodian_current_head_mismatch"),
    ("uncertain", "custodian_current_unavailable"),
    ("unavailable", "custodian_current_unavailable"),
])
def test_custodian_must_prove_exact_current_before_opening_transaction(fixture_history, monkeypatch, mode, reason):
    _, complete, pin = fixture_history
    observations = {
        "advanced": journal.Outcome("OBSERVED_ONLY", journal.Head(3, "a"*64)),
        "uncertain": journal.Outcome("PENDING_REQUIRES_REVIEW", pin.head),
        "unavailable": journal.JournalError("not current"),
    }
    with pytest.raises(replay.ReplayBlocked, match=reason):
        asyncio.run(replay.replay_quarantined(None, complete.encode(), pin,
                    custodian=reader(monkeypatch, observations[mode])))


@pytest.mark.parametrize("fault", ["fence", "catalogue", "receipt", "extra_object", "no_maintenance"])
def test_uncertainty_leaves_transaction_uncommitted(fixture_history, monkeypatch, tmp_path, fault):
    _, complete, pin = fixture_history
    effects = []

    class Connection:
        def is_in_transaction(self): return False

        @asynccontextmanager
        async def transaction(self, *, isolation):
            try:
                yield
            except Exception:
                effects.append("rollback")
                raise
            else:
                effects.append("commit")

        async def fetch(self, statement):
            if statement == replay.TABLES:
                return [{"tablename": table} for table in replay.OWNERS]
            return [{"id": pin.account_id}, {"id": pin.protected_account_id}]

        async def fetchval(self, statement, *args):
            if statement==replay.MAINTENANCE_HELD:
                return fault!="no_maintenance" and args==(73,)
            if statement==replay.CATALOGUE:
                return CATALOGUE_TEXT if fault!="extra_object" else '[["schema", "hidden"]]'
            if statement == replay.FENCE:
                return True
            if statement == "SELECT version_num FROM public.alembic_version":
                return replay.SCHEMA
            if statement.startswith("SELECT oid::text"):
                return "42"
            if "pg_inherits" in statement:
                assert "pg_constraint" in statement
                return fault=="catalogue"
            if "pg_current_xact_id" in statement:
                return "123"
            if "count(*)" in statement:
                return 1
            return False

        async def execute(self, statement, *args):
            if statement.startswith("DELETE"):
                effects.append("delete")

    async def same_digest(*_):
        return b"same"

    monkeypatch.setattr(replay, "_digest_protected", same_digest)
    class FailingWitness(Witness):
        def require_held(self,supplied):
            if fault=="fence" and effects: raise journal.JournalError("fence unavailable")
    options=fenced_call(pin,monkeypatch,tmp_path,FailingWitness())
    def unconfirmed(*_): raise replay.ReplayBlocked("attempt_storage_unconfirmed")
    monkeypatch.setattr(type(options["attempts"]),"record",unconfirmed)
    expected={"fence":"durable_fence_unconfirmed","catalogue":"unreviewed_database_behavior",
              "receipt":"attempt_storage_unconfirmed","extra_object":"unreviewed_fixture_catalogue",
              "no_maintenance":"maintenance_quarantine_unconfirmed"}[fault]
    with pytest.raises(replay.ReplayBlocked,match=expected):
        asyncio.run(replay.replay_with_fence(Connection(),complete.encode(),pin,**options))
    assert effects == (["delete"]*6 if fault in ("fence","receipt") else [])+["rollback"]


def test_fence_bound_to_one_postgres_target_and_operation(fixture_history, monkeypatch, tmp_path):
    _, complete, pin = fixture_history
    token="55555555-5555-4555-8555-555555555555"
    field=replay.replay_binding(pin,"42")
    assert field != replay.replay_binding(pin,"43")
    assert field != replay.replay_binding(replace(pin,cluster_id="456"),"42")
    assert field != replay.replay_binding(replace(pin,account_id=PROTECTED,protected_account_id=ACCOUNT),"42")
    receipt=replay.Reservation(token,pin.head,0,field)

    class FenceClient:
        def require_held(self, supplied):
            raise journal.JournalError("no live custodian")

    monkeypatch.setattr(replay,"UnixReplayFenceClient",FenceClient)
    options=fenced_call(pin,monkeypatch,tmp_path,FenceClient())
    for overrides,reason in (
        ({"database_oid":"43"},"fence_target_or_operation_mismatch"),
        ({"operation_id":SUBJECT},"fence_target_or_operation_mismatch"),
        ({"custodian":None},"durable_fence_required"),
        ({},"durable_fence_unconfirmed"),
    ):
        with pytest.raises(replay.ReplayBlocked,match=reason):
            asyncio.run(replay.replay_with_fence(None,complete.encode(),pin,**(options|overrides)))


def test_lost_start_ack_never_enters_transaction_or_retries(fixture_history, monkeypatch, tmp_path):
    from ops.backup.erasure_anchor import SQLiteAnchor
    from ops.backup.erasure_replay_fence import ReplayFenceAnchor

    _,complete,pin=fixture_history
    token="55555555-5555-4555-8555-555555555555"
    path=tmp_path/"custodian.sqlite"
    profile=dict(scope=replay.SCOPE,generation=SUBJECT,location="synthetic://replay/ack")
    SQLiteAnchor(path,**profile).create(pin.head)
    anchor=ReplayFenceAnchor(path,**profile)
    anchor.install_empty_fence()
    receipt=anchor.reserve(anchor.load(),token,replay.replay_binding(pin,"42"))

    class LostAck:
        def require_held(self,supplied):
            anchor.require_held(supplied)

        def start_once(self,supplied):
            anchor.start_once(supplied)
            raise OSError("reply lost after durable write")

    class NotInTransaction:
        def is_in_transaction(self): return False
    options=fenced_call(pin,monkeypatch,tmp_path,LostAck()) | {"receipt":receipt}
    for _ in range(2):
        with pytest.raises(replay.ReplayBlocked,match="replay_start_unconfirmed_review_only"):
            asyncio.run(replay.replay_with_fence(NotInTransaction(),complete.encode(),pin,**options))
    assert ReplayFenceAnchor(path,**profile).require_held(receipt)==receipt

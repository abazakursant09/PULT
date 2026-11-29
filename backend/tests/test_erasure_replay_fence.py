"""Focused contract for a fence that survives the replay process."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import sqlite3
import subprocess
import sys
from threading import Barrier
import uuid

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
try:
    from ops.backup.erasure_anchor import AnchorError, SQLiteAnchor, Custodian
    from ops.backup.erasure_journal import Event, Journal, Stored, empty, genesis
    from ops.backup.erasure_replay_fence import FencedReplayCustodian, ReplayFenceAnchor, Reservation, SCOPE
finally:
    sys.path.remove(str(ROOT))

GENERATION = "11111111-1111-4111-8111-111111111111"
LOCATION = "synthetic://fixture-replay/fence"
EVENT = Event("22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333", "intent")
TOKEN = "44444444-4444-4444-8444-444444444444"
BINDING = "b" * 64


class Reader:
    scope, location = SCOPE, LOCATION

    def read(self):
        return Stored(empty(SCOPE).encode(), '"fixture"')


@pytest.fixture
def anchors(tmp_path):
    path = tmp_path / "anchor.sqlite"
    pins = {"scope": SCOPE, "location": LOCATION, "generation": GENERATION}
    legacy = SQLiteAnchor(path, **pins)
    legacy.create(genesis(SCOPE))
    return path, pins, legacy, ReplayFenceAnchor(path, **pins)


def test_exact_head_reservation_blocks_legacy_and_current_writers(anchors):
    _, _, legacy, anchor = anchors
    anchor.install_empty_fence()
    head = genesis(SCOPE)
    before = anchor.load()
    prepared = Journal(Reader(), SCOPE).prepare(EVENT, head)
    receipt = FencedReplayCustodian(anchor, Reader()).reserve(head, TOKEN, BINDING)
    assert receipt == Reservation(TOKEN, head, before.revision, BINDING)
    for blocked in (legacy, anchor):
        with pytest.raises(AnchorError):
            blocked.prepare(before, str(uuid.uuid4()), prepared)
    with pytest.raises(AnchorError, match="already held"):
        FencedReplayCustodian(anchor, Reader()).reserve(head, str(uuid.uuid4()), BINDING)
    with pytest.raises(AnchorError, match="receipt mismatch"):
        anchor.require_held(Reservation(str(uuid.uuid4()), head, before.revision, BINDING))
    with pytest.raises(AnchorError, match="receipt mismatch"):
        anchor.require_held(Reservation(TOKEN, head, before.revision, "a"*64))
    assert anchor.require_held(receipt) == receipt
    assert anchor.load() == before


def test_pending_writer_prevents_install_and_reserve(anchors):
    _, _, legacy, anchor = anchors
    head = genesis(SCOPE)
    custodian = Custodian(legacy, Reader())
    custodian.prepare(EVENT, attempt_id=str(uuid.uuid4()))
    with pytest.raises(AnchorError, match="pending writer"):
        anchor.install_empty_fence()
    assert legacy.load().pending is not None


def test_writer_winning_after_install_prevents_reservation(anchors):
    _, _, _, anchor = anchors
    anchor.install_empty_fence()
    head = genesis(SCOPE)
    old = anchor.load()
    Custodian(anchor, Reader()).prepare(EVENT, attempt_id=str(uuid.uuid4()))
    with pytest.raises(AnchorError, match="changed or pending"):
        anchor.reserve(old, TOKEN, BINDING)
    assert anchor.load().pending is not None


def test_foreign_scope_and_missing_installations_are_closed(anchors):
    path, pins, _, anchor = anchors
    with pytest.raises(AnchorError, match="unsupported custodian objects"):
        anchor.load()
    with pytest.raises(AnchorError, match="synthetic only"):
        ReplayFenceAnchor(path, **(pins | {"scope": "working"}))


def test_fence_sql_is_immutable_and_trigger_tamper_detected(anchors):
    path, _, _, anchor = anchors
    anchor.install_empty_fence()
    FencedReplayCustodian(anchor, Reader()).reserve(genesis(SCOPE), TOKEN, BINDING)
    with sqlite3.connect(path) as conn:
        with pytest.raises(sqlite3.IntegrityError, match="release protocol not installed"):
            conn.execute("DELETE FROM replay_fence")
        with pytest.raises(sqlite3.IntegrityError, match="release protocol not installed"):
            conn.execute("INSERT OR REPLACE INTO replay_fence VALUES(1,'wrong',0,'wrong',0,'wrong')")
        with pytest.raises(sqlite3.IntegrityError, match="replay fence active"):
            conn.execute("UPDATE anchor SET seq=99")
        conn.execute("DROP TRIGGER replay_freeze_attempts_insert")
    with pytest.raises(AnchorError, match="unsupported custodian objects"):
        anchor.load()


def test_force_kill_does_not_release_committed_fence(anchors):
    path, pins, legacy, anchor = anchors
    anchor.install_empty_fence()
    head = genesis(SCOPE)
    code = f"""
from pathlib import Path
import time
from ops.backup.erasure_replay_fence import ReplayFenceAnchor
path=Path({str(path)!r})
anchor=ReplayFenceAnchor(path, **{pins!r})
anchor.start_once(anchor.reserve(anchor.load(), {TOKEN!r}, {BINDING!r}))
print("FENCED_AND_STARTED", flush=True)
time.sleep(90)
"""
    with subprocess.Popen([sys.executable, "-B", "-c", code], cwd=ROOT, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, text=True) as proc:
        try:
            # The child has either produced a committed receipt or failed fast.
            assert proc.stdout.readline().strip() == "FENCED_AND_STARTED"
        finally:
            proc.kill()
            proc.wait(timeout=10)
    reopened = ReplayFenceAnchor(path, **pins)
    assert reopened.require_held(Reservation(TOKEN, head, 0, BINDING)).head == head
    with pytest.raises(AnchorError,match="already started"):
        reopened.start_once(Reservation(TOKEN,head,0,BINDING))
    with pytest.raises(AnchorError):
        reopened.prepare(reopened.load(), str(uuid.uuid4()), Journal(Reader(), SCOPE).prepare(EVENT, head))
    with pytest.raises(AnchorError):
        legacy.load()


def test_only_one_simultaneous_start_and_restart_cannot_clear_it(anchors):
    path,pins,_,anchor=anchors
    anchor.install_empty_fence()
    receipt=anchor.reserve(anchor.load(),TOKEN,BINDING)
    start=Barrier(2)

    def claim():
        isolated=ReplayFenceAnchor(path,**pins)
        start.wait(timeout=5)
        try:
            return isolated.start_once(receipt)==receipt
        except AnchorError:
            return False

    with ThreadPoolExecutor(max_workers=2) as pool:
        tasks=[pool.submit(claim),pool.submit(claim)]
        grants=sum(task.result(timeout=10) for task in tasks)
    # SQLite uses timeout=0: simultaneous access can also deny both. The
    # positive path is exercised separately by the single-start tests.
    assert grants<=1
    restarted=ReplayFenceAnchor(path,**pins)
    assert restarted.require_held(receipt)==receipt
    if grants:
        with pytest.raises(AnchorError,match="already started"):
            restarted.start_once(receipt)
    with sqlite3.connect(path) as conn:
        assert conn.execute("SELECT count(*) FROM replay_started").fetchone()[0] in range(grants,2)


def test_wrong_receipt_does_not_spend_the_start(anchors):
    path,_,_,anchor=anchors
    anchor.install_empty_fence()
    receipt=anchor.reserve(anchor.load(),TOKEN,BINDING)
    with pytest.raises(AnchorError,match="receipt mismatch"):
        anchor.start_once(Reservation(TOKEN,receipt.head,receipt.revision,"c"*64))
    assert anchor.start_once(receipt)==receipt
    with sqlite3.connect(path) as conn:
        with pytest.raises(sqlite3.IntegrityError,match="permanent"):
            conn.execute("DELETE FROM replay_started")
        with pytest.raises(sqlite3.IntegrityError,match="unused fence"):
            conn.execute("INSERT OR REPLACE INTO replay_started VALUES(1)")

import asyncio
from contextlib import asynccontextmanager
from dataclasses import replace
from pathlib import Path
import sys

import pytest

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
try:
    from ops.backup import erasure_replay_reconciliation as rec
    from ops.backup import erasure_quarantine_replay as replay
    from ops.backup.erasure_quarantine_replay import Authority, ReplayBlocked, replay_binding
    from ops.backup.erasure_journal import Head
    from ops.backup.erasure_replay_fence import Reservation
finally:
    sys.path.remove(str(ROOT))

SUBJECT="11111111-1111-4111-8111-111111111111"
A="22222222-2222-4222-8222-222222222222"
B="33333333-3333-4333-8333-333333333333"
OP="44444444-4444-4444-8444-444444444444"


@pytest.fixture
def setup(tmp_path,monkeypatch):
    pin=Authority(Head(2,"a"*64),SUBJECT,A,B,"123","b"*64)
    receipt=Reservation(OP,pin.head,7,replay_binding(pin,"42"))
    record=rec._attempt(pin,"42",OP,receipt,"555")
    log=rec.AttemptLog(tmp_path)
    monkeypatch.setattr(rec.AttemptLog,"read",lambda self,oper:record)
    class Witness:
        def require_held(self,value): assert value==receipt
    monkeypatch.setattr(rec,"UnixReplayFenceClient",Witness)
    monkeypatch.setattr(replay,"UnixReplayFenceClient",Witness)
    monkeypatch.setattr(replay,"FIXTURE_CATALOGUE_SHA256",pin.catalogue_digest)
    return pin, {"database_oid":"42","operation_id":OP,"receipt":receipt,
                 "custodian":Witness(),"attempts":log}, record


@pytest.mark.parametrize("status,result",[
    ("committed","COMMITTED_REVIEW_ONLY"),("aborted","ABORTED_REVIEW_ONLY"),
    ("in progress","UNKNOWN_REVIEW_ONLY"),(None,"UNKNOWN_REVIEW_ONLY"),
])
def test_read_only_and_no_right_to_retry_or_release(setup,status,result):
    pin,args,_=setup
    calls=[]
    class Admin:
        @asynccontextmanager
        async def transaction(self,*,readonly):
            assert readonly is True
            yield
        async def fetchval(self,query,*values):
            calls.append(query)
            if query==rec.ADMIN:
                assert values==("123","pult_rollback_fixture","42")
                return True
            assert query.startswith("SELECT pg_xact_status") and values==("555",)
            return status
    assert asyncio.run(rec.reconcile_commit(Admin(),pin,**args))=={
        "disposition":result,"retry_authorized":False,"release_authorized":False}
    assert len(calls)==2


def test_wrong_receipt_binding_never_accesses_database(setup,monkeypatch):
    pin,args,record=setup
    monkeypatch.setattr(rec.AttemptLog,"read",lambda self,oper:replace(record,binding="f"*64))
    with pytest.raises(ReplayBlocked,match="attempt_target_mismatch"):
        asyncio.run(rec.reconcile_commit(None,pin,**args))


def test_existing_operation_never_enters_replay(setup,monkeypatch):
    pin,args,_=setup
    def refused(self,operation):
        raise ReplayBlocked("attempt_exists_reconcile_only")
    monkeypatch.setattr(rec.AttemptLog,"ensure_unused",refused)
    with pytest.raises(ReplayBlocked,match="attempt_exists_reconcile_only"):
        asyncio.run(rec.replay_once(None,b"",pin,maintenance=None,**args))

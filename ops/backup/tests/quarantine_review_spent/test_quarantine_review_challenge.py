import json
from dataclasses import asdict, replace
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import sys

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from quarantine_review_challenge import Challenge, Reviewer, attest, payload
from quarantine_exit_dry_run import Evidence, EXPECTED, Scope, assess

SCOPE=Scope("123","42","44444444-4444-4444-8444-444444444444","a"*64,"b"*64,2,"c"*64)


@pytest.fixture
def actors():
    key=Ed25519PrivateKey.generate()
    now=[100.0]
    return key,Reviewer(key.public_key().public_bytes_raw(),clock=lambda:now[0]),now


def test_only_pinned_signer_and_fresh_request(actors):
    key,r,_=actors
    challenge=r.issue(SCOPE)
    assert r.verify(challenge,Ed25519PrivateKey.generate().sign(payload(challenge)),expected_scope=SCOPE) is None
    signature=attest(key,challenge,SCOPE)
    assert r.verify(challenge,signature[:-1]+bytes([signature[-1]^1]),expected_scope=SCOPE) is None
    assert r.verify(challenge,signature,expected_scope=SCOPE).result=="CURRENT_INDEPENDENT_HEAD"
    assert r.verify(challenge,signature,expected_scope=SCOPE) is None


@pytest.mark.parametrize("elapsed",[15,16,-1])
def test_expiry_and_clock_rollback_fail_closed(actors,elapsed):
    key,r,now=actors
    c=r.issue(SCOPE)
    now[0]+=elapsed
    assert r.verify(c,attest(key,c,SCOPE),expected_scope=SCOPE) is None


@pytest.mark.parametrize("change",[{"database_oid":"43"},{"journal_sequence":3},{"journal_sha256":"d"*64},
    {"archive_sha256":"d"*64},{"catalogue_sha256":"d"*64}])
def test_changes_in_held_or_expected_scope_fail(actors,change):
    key,r,_=actors
    challenge=r.issue(SCOPE)
    other=replace(SCOPE,**change)
    with pytest.raises(ValueError): attest(key,challenge,other)
    assert r.verify(challenge,attest(key,challenge,SCOPE),expected_scope=other) is None


def test_old_reply_and_restart_refused(actors):
    key,r,_=actors
    old=r.issue(SCOPE)
    signature=attest(key,old,SCOPE)
    fresh=r.issue(SCOPE)
    assert r.verify(old,signature,expected_scope=SCOPE) is None
    assert r.verify(fresh,signature,expected_scope=SCOPE) is None
    restarted=Reviewer(key.public_key().public_bytes_raw())
    assert restarted.verify(old,signature,expected_scope=SCOPE) is None


def test_concurrent_acceptance_only_once(actors):
    key,r,_=actors
    c=r.issue(SCOPE)
    signature=attest(key,c,SCOPE)
    with ThreadPoolExecutor(2) as pool:
        first=pool.submit(r.verify,c,signature,expected_scope=SCOPE)
        second=pool.submit(r.verify,c,signature,expected_scope=SCOPE)
        assert sum(f.result() is not None for f in (first,second))==1


def test_separate_synthetic_signer_and_hold_if_no_reply():
    # The child owns its test private key; only its public key and signature cross the pipe.
    code='''
import json,sys
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from quarantine_exit_dry_run import Scope
from quarantine_review_challenge import Challenge,attest
state=Scope(**json.loads(sys.stdin.readline()))
key=Ed25519PrivateKey.generate()
print(key.public_key().public_bytes_raw().hex(),flush=True)
request=json.loads(sys.stdin.readline())
print(attest(key,Challenge(request["nonce"],Scope(**request["scope"])),state).hex(),flush=True)
'''
    with subprocess.Popen([sys.executable,"-B","-c",code],cwd=Path(__file__).parent,
                          stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as child:
        try:
            child.stdin.write(json.dumps(asdict(SCOPE))+"\n")
            child.stdin.flush()
            public_pin=bytes.fromhex(child.stdout.readline())
            r=Reviewer(public_pin)
            c=r.issue(SCOPE)
            child.stdin.write(json.dumps(asdict(c))+"\n")
            child.stdin.flush()
            signature=bytes.fromhex(child.stdout.readline())
            assert child.wait(timeout=10)==0
        finally:
            if child.poll() is None: child.kill()
    evidence={name:Evidence(SCOPE,c.nonce,status) for name,status in EXPECTED if name!="journal"}
    assert assess(SCOPE,c.nonce,evidence)["technical_evidence"]=="HOLD"
    evidence["journal"]=r.verify(c,signature,expected_scope=SCOPE)
    assert assess(SCOPE,c.nonce,evidence)=={"technical_evidence":"READY_FOR_SEPARATE_REVIEW",
                                           "reasons":(),"release_authorized":False}

from dataclasses import replace

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from post_restore_hold import PostRestoreReview
from quarantine_review_challenge import RECOVERY_PURPOSE, attest
from test_quarantine_review_challenge import SCOPE


def expect(result,decision="HOLD"):
    assert result=={"decision":decision,"automatic_admission":False,"release_authorized":False}


@pytest.fixture
def recovery():
    key=Ed25519PrivateKey.generate()
    clock=[20.0]
    factory=lambda: PostRestoreReview(key.public_key().public_bytes_raw(),clock=lambda:clock[0])
    return key,factory,clock


def test_recovery_default_and_missing_response_hold(recovery):
    _,new,_=recovery
    process=new()
    expect(process.decide(SCOPE))
    expect(process.decide(SCOPE,challenge=process.begin(SCOPE)))


@pytest.mark.parametrize("key",[None,b"",b"x"*31])
def test_missing_or_unusable_trust_pin_has_no_path_to_admission(key):
    process=PostRestoreReview(key)
    assert process.begin(SCOPE) is None
    expect(process.decide(SCOPE))


def test_restored_valid_history_does_not_resume_old_review(recovery):
    key,new,_=recovery
    prior=new()
    saved=prior.begin(SCOPE)
    response=attest(key,saved,SCOPE,purpose=RECOVERY_PURPOSE)
    expect(prior.decide(SCOPE,challenge=saved,response=response),"READY_FOR_SEPARATE_REVIEW")
    fresh=new()
    expect(fresh.decide(SCOPE,challenge=saved,response=response))
    current=fresh.begin(SCOPE)
    assert current.nonce!=saved.nonce
    expect(fresh.decide(SCOPE,challenge=current,response=response))


def test_fresh_authentication_only_prepares_separate_review(recovery):
    key,new,_=recovery
    current=new()
    c=current.begin(SCOPE)
    sig=attest(key,c,SCOPE,purpose=RECOVERY_PURPOSE)
    expect(current.decide(SCOPE,challenge=c,response=sig),"READY_FOR_SEPARATE_REVIEW")
    expect(current.decide(SCOPE,challenge=c,response=sig))


def test_wrong_key_and_regular_custodian_domain_not_accepted(recovery):
    key,new,_=recovery
    current=new()
    c=current.begin(SCOPE)
    expect(current.decide(SCOPE,challenge=c,response=attest(key,c,SCOPE)))
    wrong=Ed25519PrivateKey.generate()
    expect(current.decide(SCOPE,challenge=c,response=attest(wrong,c,SCOPE,purpose=RECOVERY_PURPOSE)))


@pytest.mark.parametrize("change",[False,True])
def test_move_target_or_expire_response_holds(recovery,change):
    key,new,clock=recovery
    current=new()
    c=current.begin(SCOPE)
    target=replace(SCOPE,database_oid="43") if change else SCOPE
    if not change: clock[0]+=15
    expect(current.decide(target,challenge=c,response=attest(key,c,SCOPE,purpose=RECOVERY_PURPOSE)))

from dataclasses import replace

import pytest

from quarantine_exit_dry_run import Evidence, EXPECTED, Scope, assess

SCOPE=Scope("123","42","44444444-4444-4444-8444-444444444444","a"*64,"b"*64,2,"c"*64)
NOW="11111111-1111-4111-8111-111111111111"
EARLIER="22222222-2222-4222-8222-222222222222"


@pytest.fixture
def evidence():
    return {key:Evidence(SCOPE,NOW,status) for key,status in EXPECTED}


def test_complete_inputs_are_for_review_only(evidence):
    assert assess(SCOPE,NOW,evidence)=={"technical_evidence":"READY_FOR_SEPARATE_REVIEW",
                                       "reasons":(),"release_authorized":False}


def hold(result, reason):
    assert result["technical_evidence"]=="HOLD"
    assert result["release_authorized"] is False
    assert reason in result["reasons"]


@pytest.mark.parametrize("kind",[name for name,_ in EXPECTED])
def test_each_missing_proof_holds(evidence,kind):
    del evidence[kind]
    hold(assess(SCOPE,NOW,evidence),kind+":missing_or_invalid")


@pytest.mark.parametrize("kind",[name for name,_ in EXPECTED])
def test_each_earlier_review_holds(evidence,kind):
    evidence[kind]=replace(evidence[kind],review_nonce=EARLIER)
    hold(assess(SCOPE,NOW,evidence),kind+":different_review")


@pytest.mark.parametrize("change",[
    {"cluster":"456"},{"database_oid":"43"},{"operation":EARLIER},{"archive_sha256":"d"*64},
    {"catalogue_sha256":"d"*64},{"journal_sha256":"d"*64},{"journal_sequence":3},
])
def test_any_scope_change_holds(evidence,change):
    evidence["restore"]=replace(evidence["restore"],scope=replace(SCOPE,**change))
    hold(assess(SCOPE,NOW,evidence),"restore:scope_mismatch")


@pytest.mark.parametrize("key,bad",[("commit","ABORTED_REVIEW_ONLY"),("commit","UNKNOWN_REVIEW_ONLY"),
    ("journal","UNAVAILABLE"),("barriers","UNCONFIRMED"),("integrity","OTHER_CLIENT_CHANGED"),
    ("restore",True)])
def test_unknown_or_contradictory_outcomes_hold(evidence,key,bad):
    evidence[key]=replace(evidence[key],result=bad)
    hold(assess(SCOPE,NOW,evidence),key+":not_confirmed")


def test_input_cannot_add_release_permission(evidence):
    evidence["release_authorized"]=True
    hold(assess(SCOPE,NOW,evidence),"unrecognized_evidence")


@pytest.mark.parametrize("scope,nonce",[(None,NOW),(replace(SCOPE,journal_sequence=True),NOW),(SCOPE,"")])
def test_invalid_context_holds(evidence,scope,nonce):
    hold(assess(scope,nonce,evidence),"invalid_review_context")

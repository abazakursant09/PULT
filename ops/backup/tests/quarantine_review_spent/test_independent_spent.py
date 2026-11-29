import pytest

from independent_spent import exercise


OP="44444444-4444-4444-8444-444444444444"
BINDING="a"*64


class Store:
    def __init__(self,name,state,trail,fail=None):
        self.name,self.state,self.trail,self.fail=name,state,trail,fail

    def __call__(self,operation,binding,write):
        assert (operation,binding)==(OP,BINDING)
        self.trail.append((self.name,write))
        if not write:
            return self.state
        assert self.state==("PREPARED" if write=="finish" else "READY")
        self.state="PREPARED" if write=="prepare" else "SPENT"
        if self.fail==write:
            raise OSError("synthetic lost confirmation")
        return "RECORDED"


@pytest.mark.parametrize("primary,witness,outcome",[
    ("READY","UNKNOWN","HOLD_STATE_UNAVAILABLE"),
    ("UNKNOWN","READY","HOLD_STATE_UNAVAILABLE"),
    ("SPENT","UNKNOWN","HOLD_STATE_UNAVAILABLE"),
    ("UNKNOWN","UNKNOWN","HOLD_STATE_UNAVAILABLE"),
    ("READY","SPENT","HOLD_STATE_MISMATCH"),
    ("SPENT","READY","HOLD_STATE_MISMATCH"),
    ("SPENT","SPENT","HOLD_ALREADY_SPENT"),
    ("PREPARED","READY","HOLD_STATE_MISMATCH"),
    ("PREPARED","SPENT","HOLD_STATE_MISMATCH"),
])
def test_no_writes_to_parts_when_proof_isnt_complete(primary,witness,outcome):
    trail=[]
    assert exercise(OP,BINDING,Store("p",primary,trail),Store("w",witness,trail))=={
        "disposition":outcome,"release_authorized":False}
    assert trail==[("p",False),("w",False)]


def test_primary_intent_then_independent_spend_then_primary_exactly_once():
    trail=[]
    p,w=Store("p","READY",trail),Store("w","READY",trail)
    assert exercise(OP,BINDING,p,w)=={"disposition":"SIMULATION_RECORDED","release_authorized":False}
    assert trail==[("p",False),("w",False),("p","prepare"),("w",True),("p","finish")]
    assert exercise(OP,BINDING,p,w)["disposition"]=="HOLD_ALREADY_SPENT"


@pytest.mark.parametrize("failed",["p","w"])
def test_lost_confirmation_never_grants_retry_or_release(failed):
    trail=[]
    p,w=Store("p","READY",trail,"finish" if failed=="p" else None),Store("w","READY",trail,True if failed=="w" else None)
    assert exercise(OP,BINDING,p,w)=={"disposition":"HOLD_WRITE_UNCONFIRMED","release_authorized":False}
    assert exercise(OP,BINDING,p,w)["disposition"]==("HOLD_STATE_MISMATCH" if failed=="w" else "HOLD_ALREADY_SPENT")
    if failed=="w":
        w.state="READY"  # The primary intent survives rollback of the recorded but unacknowledged spend.
        assert exercise(OP,BINDING,p,w)=={"disposition":"HOLD_STATE_MISMATCH","release_authorized":False}


def test_unbound_operation_cannot_touch_either_store():
    trail=[]
    p,w=Store("p","READY",trail),Store("w","READY",trail)
    assert exercise(OP,"invalid",p,w)=={"disposition":"HOLD_STATE_UNAVAILABLE","release_authorized":False}
    assert not trail

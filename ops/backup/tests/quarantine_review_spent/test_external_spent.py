import pytest

from external_spent import exercise_with_external
from test_independent_spent import OP, BINDING, Store


def check(result, expected):
    assert result=={"disposition":expected,"release_authorized":False}


def test_external_precedes_local_and_survives_joint_restore():
    trace=[]
    p,w,x=(Store(name,"READY",trace) for name in ("p","w","x"))
    check(exercise_with_external(OP,BINDING,p,w,x),"SIMULATION_RECORDED")
    assert trace==[("x",False),("p",False),("w",False),("x",True),
                   ("p",False),("w",False),("p","prepare"),("w",True),("p","finish")]
    p.state=w.state="READY"
    trace.clear()
    check(exercise_with_external(OP,BINDING,p,w,x),"HOLD_EXTERNAL_SPENT")
    assert trace==[("x",False)]


@pytest.mark.parametrize("state",["UNKNOWN","PREPARED",None])
def test_missing_or_unusable_external_does_not_touch_local_state(state):
    trace=[]
    p,w,x=(Store(name,"READY",trace) for name in ("p","w","x"))
    x.state=state
    check(exercise_with_external(OP,BINDING,p,w,x),"HOLD_EXTERNAL_UNAVAILABLE")
    assert trace==[("x",False)] and p.state==w.state=="READY"


def test_ambiguous_durable_external_write_never_starts_journals():
    trace=[]
    p,w,x=(Store(name,"READY",trace) for name in ("p","w","x"))
    x.fail=True
    check(exercise_with_external(OP,BINDING,p,w,x),"HOLD_EXTERNAL_WRITE_UNCONFIRMED")
    assert p.state==w.state=="READY" and x.state=="SPENT"
    check(exercise_with_external(OP,BINDING,p,w,x),"HOLD_EXTERNAL_SPENT")


def test_stale_read_cannot_replace_conditional_spend():
    trace=[]
    p,w=(Store(name,"READY",trace) for name in ("p","w"))
    def stale(operation,binding,write): return "SPENT" if write else "READY"
    check(exercise_with_external(OP,BINDING,p,w,stale),"HOLD_EXTERNAL_WRITE_UNCONFIRMED")
    assert trace==[("p",False),("w",False)]


def test_no_external_write_on_mismatch_or_invalid_binding():
    trace=[]
    p,w,x=(Store(name,"READY",trace) for name in ("p","w","x"))
    w.state="SPENT"
    check(exercise_with_external(OP,BINDING,p,w,x),"HOLD_JOURNALS_NOT_READY")
    check(exercise_with_external(OP,"invalid",p,w,x),"HOLD_STATE_UNAVAILABLE")
    assert trace==[("x",False),("p",False),("w",False)] and x.state=="READY"


def test_unknown_external_transport_denies_before_journals():
    trace=[]
    p,w=(Store(name,"READY",trace) for name in ("p","w"))
    def disconnected(*_): raise OSError("synthetic transport lost")
    check(exercise_with_external(OP,BINDING,p,w,disconnected),"HOLD_STATE_UNAVAILABLE")
    assert not trace

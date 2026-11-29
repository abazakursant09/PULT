"""Disposable Linux test of independent admission records. Not a release component."""
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import uuid

from independent_spent import exercise
from spent_marker import store_pin

PRIMARY, WITNESS=62533,62534
HERE=Path(__file__).resolve().parent


def child():
    from independent_spent import inspect_or_spend
    from spent_marker import StorePin
    arg=json.loads(sys.stdin.buffer.read(4096))
    if arg.get("strict_umask") is True:
        os.umask(0o777)
    print(inspect_or_spend(arg["path"],StorePin(**arg["pin"]),arg["operation"],arg["binding"],write=arg["write"]))


def run_actor(uid,path,pin,operation,binding,write,*,strict_umask=False):
    content={"path":str(path),"pin":asdict(pin),"operation":operation,"binding":binding,"write":write,
             "strict_umask":strict_umask}
    process=subprocess.run([sys.executable,"-I","-S","-B","-c",
        "import sys;sys.path.insert(0,sys.argv[1]);from independent_spent_native_proof import child;child()",
        str(HERE)],cwd=HERE,user=uid,group=uid,extra_groups=[],input=json.dumps(content),text=True,
        capture_output=True,timeout=10,env={"PATH":"/usr/bin:/bin","LANG":"C"})
    answer=process.stdout.strip()
    if process.returncode or answer not in ("READY","PREPARED","SPENT","UNKNOWN","RECORDED"):
        raise RuntimeError("synthetic_spent_actor_unproven")
    return answer


def prove():
    if not sys.platform.startswith("linux") or os.geteuid()!=0 or not __debug__:
        raise RuntimeError("synthetic_linux_root_without_optimization_required")
    completed={}
    with tempfile.TemporaryDirectory(prefix="pult-dual-spent-proof-") as scratch:
        root=Path(scratch)
        root.chmod(0o755)
        for case in ("rollback_primary","rollback_witness","missing_before_first","missing_witness_file","missing_witness_store",
                     "different_binding","partial_write","strict_umask","race"):
            operation=str(uuid.uuid4())
            binding=hashlib.sha256(("synthetic:"+case).encode()).hexdigest()
            ready=("READY "+operation+":"+binding+"\n").encode()
            spent=("SPENT "+operation+":"+binding+"\n").encode()
            paths={}
            pins={}
            for uid,label in ((PRIMARY,"primary"),(WITNESS,"independent")):
                directory=root/(case+"-"+label)
                directory.mkdir(mode=0o700)
                artifact=directory/(operation+".ready")
                artifact.write_bytes(ready)
                artifact.chmod(0o600)
                os.chown(artifact,uid,uid)
                os.chown(directory,uid,uid)
                paths[uid]=directory
                pins[uid]=store_pin(directory)

            def own(uid,operation,binding,write):
                return run_actor(uid,paths[uid],pins[uid],operation,binding,write,strict_umask=case=="strict_umask")

            def primary(*args): return own(PRIMARY,*args)
            def witness(*args): return own(WITNESS,*args)

            def run(independent=witness):
                verdict=exercise(operation,binding,primary,independent)
                assert verdict["release_authorized"] is False
                return verdict["disposition"]

            first=paths[PRIMARY]/(operation+".spent")
            intent=paths[PRIMARY]/(operation+".intent")
            second=paths[WITNESS]/(operation+".spent")
            assert run_actor(PRIMARY,paths[WITNESS],pins[WITNESS],operation,binding,True)=="UNKNOWN"
            if case=="missing_before_first":
                (paths[WITNESS]/(operation+".ready")).unlink()
                assert run()=="HOLD_STATE_UNAVAILABLE" and not first.exists() and not second.exists()
                completed[case]="HOLD_STATE_UNAVAILABLE"
                continue
            if case=="race":
                with ThreadPoolExecutor(2) as pool:
                    values=list(pool.map(lambda _: run(),range(2)))
                assert values.count("SIMULATION_RECORDED")==1 and run()=="HOLD_ALREADY_SPENT"
                completed[case]="exactly_one"
                continue
            if case=="partial_write":
                def lose_ack(op,pin,write):
                    observed=witness(op,pin,write)
                    if write:
                        assert observed=="RECORDED"
                        raise OSError("synthetic lost acknowledgement")
                    return observed
                assert run(lose_ack)=="HOLD_WRITE_UNCONFIRMED"
                assert second.read_bytes()==spent and not first.exists() and intent.is_file()
                assert run()=="HOLD_STATE_MISMATCH"
                second.unlink()  # Restore only the witness to READY after the lost acknowledgement.
                assert run()=="HOLD_STATE_MISMATCH" and not first.exists() and not second.exists()
                completed[case]="HOLD_STATE_MISMATCH_AFTER_WITNESS_ROLLBACK"
                continue
            assert run()=="SIMULATION_RECORDED" and run()=="HOLD_ALREADY_SPENT"
            assert first.read_bytes()==second.read_bytes()==spent
            if case=="strict_umask":
                assert all((item.stat().st_mode&0o777)==0o600 for item in (first,second,intent))
                completed[case]="both_confirmed_readable"
                continue
            if case.startswith("rollback_"):
                uid=PRIMARY if case=="rollback_primary" else WITNESS
                selected=first if uid==PRIMARY else second
                # Initial snapshot contained only READY; roll back just this fixture in place.
                selected.unlink()
                if uid==PRIMARY:
                    intent.unlink()
                assert store_pin(paths[uid])==pins[uid]
                assert (paths[uid]/(operation+".ready")).read_bytes()==ready
                expected="HOLD_STATE_MISMATCH"
            else:
                want=paths[WITNESS]/(operation+".ready")
                if case=="missing_witness_file":
                    want.unlink()
                elif case=="missing_witness_store":
                    paths[WITNESS].rename(root/"retained-original-witness")
                elif case=="different_binding":
                    want.write_bytes(("READY "+operation+":"+"0"*64+"\n").encode())
                expected="HOLD_STATE_UNAVAILABLE"
            assert run()==expected
            completed[case]=expected
    return {"result":"PASS_DUAL_SYNTHETIC_SPENT_FAIL_CLOSED","controls":completed,
            "primary_and_witness_separate_uids":True,"database_access_attempted":False,
            "release_authorized":False,"temporary_fixture_removed":not root.exists()}


if __name__=="__main__":
    print(json.dumps(prove()))

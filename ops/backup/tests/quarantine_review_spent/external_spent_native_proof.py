"""Linux proof with a third synthetic role outside both journals' restore set."""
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

from external_spent import exercise_with_external
from independent_spent_native_proof import PRIMARY, WITNESS, run_actor
from spent_marker import store_pin

AUTHORITY=62535
HERE=Path(__file__).resolve().parent


def external_actor(uid,path,pin,operation,binding,write):
    source=("import json,sys;sys.path.insert(0,sys.argv[1]);from external_spent import inspect_external;"
            "from spent_marker import StorePin;a=json.loads(sys.stdin.buffer.read(4096));"
            "print(inspect_external(a['path'],StorePin(**a['pin']),a['op'],a['binding'],write=a['write']))")
    body={"path":str(path),"pin":asdict(pin),"op":operation,"binding":binding,"write":write}
    proc=subprocess.run([sys.executable,"-I","-S","-B","-c",source,str(HERE)],input=json.dumps(body),
        cwd=HERE,user=uid,group=uid,extra_groups=[],capture_output=True,text=True,timeout=12,
        env={"PATH":"/usr/bin:/bin","LANG":"C"})
    answer=proc.stdout.strip()
    if proc.returncode or answer not in ("READY","SPENT","UNKNOWN","RECORDED"):
        raise RuntimeError("external_synthetic_actor_unproven")
    return answer


def prove():
    if not sys.platform.startswith("linux") or os.geteuid()!=0 or not __debug__:
        raise RuntimeError("synthetic_linux_root_without_optimization_required")
    controls={}
    with tempfile.TemporaryDirectory(prefix="pult-recoverable-journals-") as pair_dir, \
         tempfile.TemporaryDirectory(prefix="pult-external-spent-") as external_dir:
        pair,authority=Path(pair_dir),Path(external_dir)
        for root in (pair,authority): root.chmod(0o755)
        for case in ("joint_rollback","lost_after_rollback","lost_before_first","different_binding",
                     "incomplete_transition","lost_write_answer","race"):
            op=str(uuid.uuid4())
            digest=hashlib.sha256(("synthetic-external:"+case).encode()).hexdigest()
            wire=(op+":"+digest+"\n").encode()
            paths,pins,old={},{},{}
            for role in (PRIMARY,WITNESS,AUTHORITY):
                root=authority if role==AUTHORITY else pair
                folder=root/(case+"-"+str(role))
                folder.mkdir(mode=0o700)
                marker=folder/(op+(".state" if role==AUTHORITY else ".ready"))
                marker.write_bytes(b"READY "+wire)
                marker.chmod(0o600)
                os.chown(marker,role,role)
                os.chown(folder,role,role)
                paths[role]=folder
                pins[role]=store_pin(folder)
                old[role]={f.name:f.read_bytes() for f in folder.iterdir()}

            def actor(uid,operation,binding,write):
                return run_actor(uid,paths[uid],pins[uid],operation,binding,write)

            def primary(*args): return actor(PRIMARY,*args)
            def witness(*args): return actor(WITNESS,*args)
            def external(*args): return external_actor(AUTHORITY,paths[AUTHORITY],pins[AUTHORITY],*args)

            def attempt(use=external):
                result=exercise_with_external(op,digest,primary,witness,use)
                assert result["release_authorized"] is False
                return result["disposition"]

            def contents(role): return {f.name:f.read_bytes() for f in paths[role].iterdir()}

            shadow=paths[AUTHORITY]/(op+".state")
            assert paths[AUTHORITY].parent==authority and pair not in paths[AUTHORITY].parents
            assert external_actor(PRIMARY,paths[AUTHORITY],pins[AUTHORITY],op,digest,True)=="UNKNOWN"
            assert external_actor(WITNESS,paths[AUTHORITY],pins[AUTHORITY],op,digest,True)=="UNKNOWN"
            if case=="lost_before_first":
                paths[AUTHORITY].rename(authority/"retained-missing-authority")
                assert attempt()=="HOLD_EXTERNAL_UNAVAILABLE"
                assert all(contents(role)==old[role] for role in (PRIMARY,WITNESS))
                controls[case]="HOLD_EXTERNAL_UNAVAILABLE"
                continue
            if case=="different_binding":
                shadow.write_bytes(b"READY "+op.encode()+b":"+b"0"*64+b"\n")
                assert attempt()=="HOLD_EXTERNAL_UNAVAILABLE" and all(contents(role)==old[role] for role in (PRIMARY,WITNESS))
                controls[case]="HOLD_EXTERNAL_UNAVAILABLE"
                continue
            if case=="incomplete_transition":
                pending=paths[AUTHORITY]/(op+".transition")
                pending.touch(mode=0o600)
                os.chown(pending,AUTHORITY,AUTHORITY)
                assert attempt()=="HOLD_EXTERNAL_UNAVAILABLE" and all(contents(role)==old[role] for role in (PRIMARY,WITNESS))
                controls[case]="HOLD_EXTERNAL_UNAVAILABLE"
                continue
            if case=="lost_write_answer":
                def lose(op,digest,write):
                    answer=external(op,digest,write)
                    if write:
                        assert answer=="RECORDED"
                        raise OSError("synthetic external response lost")
                    return answer
                assert attempt(lose)=="HOLD_EXTERNAL_WRITE_UNCONFIRMED"
                assert shadow.read_bytes()==b"SPENT "+wire and all(contents(role)==old[role] for role in (PRIMARY,WITNESS))
                assert attempt()=="HOLD_EXTERNAL_SPENT"
                controls[case]="HOLD_AFTER_DURABLE_EXTERNAL_SPEND_WITHOUT_ACK"
                continue
            if case=="race":
                with ThreadPoolExecutor(2) as pool:
                    results=list(pool.map(lambda _:attempt(),range(2)))
                assert results.count("SIMULATION_RECORDED")==1 and attempt()=="HOLD_EXTERNAL_SPENT"
                controls[case]="exactly_one"
                continue
            assert attempt()=="SIMULATION_RECORDED" and attempt()=="HOLD_EXTERNAL_SPENT"
            saved=contents(AUTHORITY)
            for role in (PRIMARY,WITNESS):
                stored=paths[role]/(op+".spent")
                assert stored.parent.parent==pair and stored.read_bytes()==b"SPENT "+wire
                stored.unlink()
                if role==PRIMARY:
                    intent=paths[role]/(op+".intent")
                    assert intent.parent.parent==pair and intent.read_bytes()==b"PREPARED "+wire
                    intent.unlink()
                assert contents(role)==old[role] and store_pin(paths[role])==pins[role]
            assert contents(AUTHORITY)==saved and saved[op+".state"]==b"SPENT "+wire
            if case=="lost_after_rollback":
                shadow.unlink()  # Deliberately lose the single record, leaving the directory and pin intact.
                assert store_pin(paths[AUTHORITY])==pins[AUTHORITY] and not contents(AUTHORITY)
                assert attempt()=="HOLD_EXTERNAL_UNAVAILABLE"
                assert all(contents(role)==old[role] for role in (PRIMARY,WITNESS))
                controls[case]="HOLD_EXTERNAL_UNAVAILABLE"
            else:
                assert attempt()=="HOLD_EXTERNAL_SPENT"
                def stale_ready(op,digest,write):
                    return external(op,digest,True) if write else "READY"
                assert attempt(stale_ready)=="HOLD_EXTERNAL_WRITE_UNCONFIRMED"
                assert all(contents(role)==old[role] for role in (PRIMARY,WITNESS))
                controls[case]="HOLD_EXTERNAL_SPENT"
                controls["stale_external_ready"]="conditional_write_refused"
    return {"result":"PASS_SYNTHETIC_EXTERNAL_SPENT_SURVIVES_JOINT_ROLLBACK","controls":controls,
            "external_uid_separate":True,"separate_restore_roots":True,
            "database_access_attempted":False,"release_authorized":False,
            "temporary_fixtures_removed":not pair.exists() and not authority.exists()}


if __name__=="__main__":
    print(json.dumps(prove()))

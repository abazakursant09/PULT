"""Synthetic Linux principals, pinned signer identity and authoritative consume-once proof."""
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

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from quarantine_exit_dry_run import Scope
from quarantine_review_challenge import Challenge, Reviewer, attest, payload
from spent_marker import StorePin, consume_once, store_pin

KEEPER, OPERATOR, WITNESS = 62521, 62522, 62533
SELF = Path(__file__).resolve()
SCOPE = Scope("123","42","44444444-4444-4444-8444-444444444444","a"*64,"b"*64,2,"c"*64)


def actor():
    mode,path = sys.argv[2],Path(sys.argv[3])
    supplied=json.loads(sys.stdin.buffer.read(12000))
    if mode=="sign":
        assert os.geteuid()==KEEPER
        key=Ed25519PrivateKey.from_private_bytes(path.read_bytes())
        original=Scope(**supplied["trusted_scope"])
        request=supplied["request"]
        response=attest(key,Challenge(request["nonce"],Scope(**request["scope"])),original)
        print(response.hex())
    elif mode=="consume":
        assert os.geteuid()==WITNESS
        print(json.dumps(consume_once(path,StorePin(**supplied["pin"]),supplied["operation"])))
    elif mode=="interruption":
        assert os.geteuid()==WITNESS
        # Model a crash immediately after exclusive creation, before the response.
        name=str(uuid.UUID(supplied["operation"]))+".spent"
        fd=os.open(path/name,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
        os.close(fd)
        os._exit(91)
    elif mode=="access":
        assert os.geteuid() in (OPERATOR,KEEPER)
        try:
            with path.open("rb+"): pass
        except PermissionError:
            print("REFUSED")
        else:
            raise AssertionError("wrong role reached spent marker")
    else:
        raise ValueError("unsupported synthetic actor")


def invoke(uid, mode, path, body, *, rc=0):
    result=subprocess.run([sys.executable,"-I","-B","-c",
        "import sys;sys.path.insert(0,sys.argv[1]);sys.argv=['native_proof','--actor']+sys.argv[2:];"
        "from native_proof import actor;actor()",str(SELF.parent),mode,str(path)],
        input=json.dumps(body),capture_output=True,text=True,timeout=12,user=uid,group=uid,extra_groups=[],
        env={"PATH":"/usr/bin:/bin","LANG":"C","PYTHONDONTWRITEBYTECODE":"1"})
    if result.returncode!=rc:
        raise AssertionError(mode+" synthetic actor did not return expected status: "+result.stderr[-1200:])
    return result.stdout.strip()


def private_dir(parent, name, uid):
    directory=parent/name
    directory.mkdir(mode=0o700)
    os.chmod(directory,0o700)
    os.chown(directory,uid,uid)
    return directory


def prove():
    assert os.geteuid()==0 and sys.platform.startswith("linux") and __debug__
    with tempfile.TemporaryDirectory(prefix="pult-synthetic-spent-") as temp:
        root=Path(temp)
        root.chmod(0o755)
        keeper=private_dir(root,"custody",KEEPER)
        operator=private_dir(root,"restore-cache",OPERATOR)
        external=private_dir(root,"external-spent",WITNESS)
        pin=store_pin(external)
        signing=Ed25519PrivateKey.generate()
        private=keeper/"test-private"
        private.write_bytes(signing.private_bytes_raw())
        os.chmod(private,0o400)
        os.chown(private,KEEPER,KEEPER)
        public_pin=root/"reviewer-public-pin"
        pin_bytes=signing.public_key().public_bytes_raw()
        public_pin.write_bytes(pin_bytes)
        public_pin.chmod(0o444)
        before_key=hashlib.sha256(public_pin.read_bytes()).hexdigest()
        del signing
        payloads=[keeper/"review-cache",operator/"restored-permit"]
        for path,uid in zip(payloads,(KEEPER,OPERATOR)):
            path.write_bytes(b"READY_BEFORE_RESTORE")
            os.chown(path,uid,uid)
            path.chmod(0o600)
        old={path:path.read_bytes() for path in payloads}

        def request(reviewer):
            c=reviewer.issue(SCOPE)
            signature=bytes.fromhex(invoke(KEEPER,"sign",private,{"trusted_scope":asdict(SCOPE),"request":asdict(c)}))
            assert reviewer.verify(c,Ed25519PrivateKey.generate().sign(payload(c)),expected_scope=SCOPE) is None
            return c,signature

        reviewer=Reviewer(public_pin.read_bytes())
        first,signature=request(reviewer)
        assert reviewer.verify(first,signature,expected_scope=SCOPE) is not None
        assert reviewer.verify(first,signature,expected_scope=SCOPE) is None
        claim={"pin":asdict(pin),"operation":SCOPE.operation}
        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs=[pool.submit(invoke,WITNESS,"consume",external,claim) for _ in range(2)]
            assert sorted(json.loads(j.result()) for j in jobs)==[False,True]
        original=external/(SCOPE.operation+".spent")
        assert all(invoke(role,"access",original,{})=="REFUSED" for role in (KEEPER,OPERATOR))

        for path,backup in old.items():
            path.write_bytes(b"SPENT_AFTER_USE")
            path.write_bytes(backup)  # restore stale cache, not the separate writer's state
            assert path.read_bytes()==b"READY_BEFORE_RESTORE"
        assert hashlib.sha256(public_pin.read_bytes()).hexdigest()==before_key
        restarted=Reviewer(public_pin.read_bytes())
        assert restarted.verify(first,signature,expected_scope=SCOPE) is None
        second,new_response=request(restarted)
        assert restarted.verify(second,new_response,expected_scope=SCOPE) is not None
        assert invoke(WITNESS,"consume",external,claim)=="false"

        crashed=str(uuid.uuid4())
        invoke(WITNESS,"interruption",external,{"operation":crashed},rc=91)
        assert invoke(WITNESS,"consume",external,{"pin":asdict(pin),"operation":crashed})=="false"
        moved=root/"original-external"
        external.rename(moved)
        assert invoke(WITNESS,"consume",external,claim)=="false"
        private_dir(root,"external-spent",WITNESS)
        assert invoke(WITNESS,"consume",external,claim)=="false"
    print("PASS_SYNTHETIC_PINNED_CUSTODY_AND_ROLLBACK_RESISTANCE",
          "alternate_key_refused replay_refused restored_caches_refused interrupted_claim_refused",
          "replaced_store_refused wrong_uid_refused no_database no_release")


if __name__=="__main__":
    prove()

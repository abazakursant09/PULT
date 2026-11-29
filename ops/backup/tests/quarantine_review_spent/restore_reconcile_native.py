"""Synthetic-only Linux proof through the exact restore.sh and a separate Unix peer."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import shlex
import shutil
import socket
import subprocess
import sys
import tempfile

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


OPS = Path(__file__).resolve().parents[2]
HOLD = (75, "", "restore: HOLD: fresh independent reconciliation required\n")
READY = (76, "", "restore: READY_FOR_SEPARATE_REVIEW: database remains closed\n")
SCOPE = dict(scope="synthetic", target="isolated-staging-test", sequence="4",
             checkpoint_sha256=hashlib.sha256(b"synthetic-checkpoint").hexdigest(),
             backup_sha256=hashlib.sha256(b"synthetic-backup").hexdigest())


@contextmanager
def install_fixture(root):
    """Bind the fake runner only in a new private mount namespace."""
    # Check propagation before touching even the isolated mount table.
    for line in Path("/proc/self/mountinfo").read_text().splitlines():
        if any(field.startswith(("shared:", "master:"))
               for field in line.split(" - ", 1)[0].split()[6:]):
            raise RuntimeError("private mount propagation required")
    subprocess.run(["/usr/bin/mount", "--bind", str(root), "/usr/local/bin"], check=True, timeout=5)
    try:
        yield Path("/usr/local/bin/restore.sh")
    finally:
        subprocess.run(["/usr/bin/umount", "/usr/local/bin"], check=True, timeout=5)


def prove():
    if sys.platform != "linux" or os.geteuid() != 0 or not __debug__:
        raise RuntimeError("isolated synthetic Linux root proof required")
    with tempfile.TemporaryDirectory(prefix="pult-rr-") as temporary:
        wrapper = Path(temporary)
        wrapper.chmod(0o755)
        root = wrapper / "runner"
        root.mkdir(mode=0o755)
        root.chmod(0o755)
        trust = root / "restore-review-trust"
        tools = root / "no-resources"
        runtime = root / "restore-review-runtime/bin"
        runtime.mkdir(parents=True)
        trust.mkdir(mode=0o755)
        tools.mkdir(mode=0o755)
        trace = root / "resource-called"
        for filename in ("restore.sh", "restore_reconcile.py"):
            shutil.copyfile(OPS / filename, root / filename)
            (root / filename).chmod(0o444)
        # Keep the pinned test interpreter and its package layout intact.
        interpreter = runtime / "python3"
        interpreter.write_text("#!/bin/sh\nexec " + shlex.quote(sys.executable) + ' "$@"\n')
        interpreter.chmod(0o555)
        for name in ("psql", "pg_restore", "rclone", "age", "integrity.sh"):
            stub = tools / name
            stub.write_text("#!/bin/sh\nprintf called > " + shlex.quote(str(trace)) + "\nexit 91\n")
            stub.chmod(0o555)
        trace.touch()
        trace.chmod(0o666)
        key = Ed25519PrivateKey.generate()
        pin = trust / "independent.ed25519.pub"
        pin.write_bytes(key.public_key().public_bytes_raw())
        pin.chmod(0o444)
        address = trust / "independent.sock"
        env = dict(PATH=str(tools), PGHOST="invalid.invalid", PGDATABASE="never-contact",
                   RESTORE_ERASURE_EXPECTED_SCOPE=SCOPE["scope"], RESTORE_REVIEW_TARGET_ID=SCOPE["target"],
                   RESTORE_ERASURE_EXPECTED_SEQUENCE=SCOPE["sequence"],
                   RESTORE_ERASURE_CHECKPOINT_SHA256=SCOPE["checkpoint_sha256"],
                   RESTORE_ERASURE_EXPECTED_CIPHER_SHA256=SCOPE["backup_sha256"])

        def restore(path, extra=()):
            run = subprocess.run(["/bin/sh", str(path), *extra], env=env,
                                 cwd=root, capture_output=True, text=True, timeout=8,
                                 user=10002, group=10002, extra_groups=[])
            assert not trace.read_bytes()
            return run.returncode, run.stdout, run.stderr

        def exchange(path, answer, *, extra=(), expect_peer=True):
            with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as listener:
                listener.settimeout(6)
                listener.bind(str(address))
                address.chmod(0o666)
                listener.listen(1)

                def witness():
                    peer, _ = listener.accept()
                    with peer:
                        peer.settimeout(4)
                        with peer.makefile("rb") as incoming:
                            data = incoming.read(1024)
                        decoded = json.loads(data)
                        assert {name: decoded[name] for name in SCOPE} == SCOPE
                        assert decoded["purpose"] == "pult.restore.reconciliation-review.v1"
                        assert decoded["result"] == "INDEPENDENTLY_RECONCILED"
                        signature = answer(data)
                        if signature:
                            peer.sendall(signature)
                        return data, signature

                try:
                    if not expect_peer:
                        result = restore(path, extra)
                        listener.settimeout(0.15)
                        try:
                            peer, _ = listener.accept()
                        except TimeoutError:
                            return result, None, None
                        peer.close()
                        raise AssertionError("blocked restore contacted signer")
                    with ThreadPoolExecutor(max_workers=1) as pool:
                        reply = pool.submit(witness)
                        result = restore(path, extra)
                        return result, *reply.result()
                finally:
                    address.unlink()

        with install_fixture(root) as installed:
            alias = wrapper / "alias.sh"
            alias.symlink_to(installed)
            assert restore(installed) == HOLD  # No source.
            assert exchange(installed, key.sign, extra=("--force",), expect_peer=False)[0] == HOLD
            assert exchange(installed, lambda _: b"")[0] == HOLD
            result, old_request, signature = exchange(installed, key.sign)
            assert result == READY
            assert exchange(alias, key.sign)[0] == READY
            outcome, new_request, _ = exchange(installed, lambda _: signature)
            assert outcome == HOLD and old_request != new_request
            assert exchange(installed, Ed25519PrivateKey.generate().sign)[0] == HOLD
            assert exchange(installed, lambda message: key.sign(
                message.replace(b"isolated-staging-test", b"different-restore")))[0] == HOLD
            assert exchange(installed, lambda message: key.sign(message) + b"!")[0] == HOLD
            pin.chmod(0o666)
            assert exchange(installed, key.sign, expect_peer=False)[0] == HOLD
            pin.chmod(0o444)
            assert not trace.read_bytes()
    return {"missing_or_stale": "HOLD", "fresh_valid": "READY_FOR_SEPARATE_REVIEW",
            "database_access_attempted": False, "release_authorized": False}


if __name__ == "__main__":
    if sys.argv[1:] == ["--isolated-child"]:
        parent = Path("/proc") / str(os.getppid()) / "ns"
        for name in ("mnt", "net"):
            if os.readlink(f"/proc/self/ns/{name}") == os.readlink(parent / name):
                raise RuntimeError("a separate synthetic namespace is required")
        print(json.dumps(prove(), sort_keys=True))
    elif len(sys.argv) == 1 and sys.platform == "linux" and os.geteuid() == 0 and __debug__:
        subprocess.run(["/usr/bin/unshare", "--net", "--mount", "--propagation", "private",
                        sys.executable, "-B", str(Path(__file__).resolve()), "--isolated-child"],
                       check=True, timeout=30)
    else:
        raise SystemExit("isolated synthetic Linux root proof required")

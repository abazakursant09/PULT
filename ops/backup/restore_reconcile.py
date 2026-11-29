"""Read-only client for a fresh, independently signed reconciliation verdict."""

import json
import os
from pathlib import Path
import re
import secrets
import socket
import stat
import sys
from time import monotonic

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey


PURPOSE = "pult.restore.reconciliation-review.v1"
WINDOW = 4.0
PIN = "independent.ed25519.pub"
SOCKET_NAME = "independent.sock"


def request(scope, target, sequence, checkpoint, backup):
    if not (re.fullmatch(r"[a-zA-Z0-9_-]{1,64}", scope)
            and re.fullmatch(r"[a-zA-Z0-9_.:-]{1,96}", target)
            and re.fullmatch(r"[1-9][0-9]{0,14}", sequence)
            and re.fullmatch(r"[0-9a-f]{64}", checkpoint)
            and re.fullmatch(r"[0-9a-f]{64}", backup)):
        raise ValueError("invalid reconciliation binding")
    fields = dict(purpose=PURPOSE, result="INDEPENDENTLY_RECONCILED",
                  nonce=secrets.token_hex(32), scope=scope, target=target,
                  sequence=sequence, checkpoint_sha256=checkpoint, backup_sha256=backup)
    return json.dumps(fields, sort_keys=True, separators=(",", ":")).encode("ascii")


def pinned_key(directory):
    """The pin is raw Ed25519, provisioned by the operator outside restored state."""
    fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        folder = os.fstat(fd)
        if folder.st_uid != 0 or folder.st_mode & 0o022:
            raise ValueError("untrusted directory")
        pin = os.open(PIN, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        with os.fdopen(pin, "rb") as public:
            metadata = os.fstat(public.fileno())
            if not stat.S_ISREG(metadata.st_mode) or metadata.st_uid != 0 or metadata.st_mode & 0o022:
                raise ValueError("untrusted pin")
            if metadata.st_size != 32:
                raise ValueError("invalid pin size")
            return Ed25519PublicKey.from_public_bytes(public.read(33))
    finally:
        os.close(fd)


def exchange(address, key, message, *, window=WINDOW):
    """Verify the one raw 64-byte signature before an absolute monotonic deadline."""
    deadline = monotonic() + window

    def set_remaining(peer):
        remaining = deadline - monotonic()
        if remaining <= 0:
            raise TimeoutError("reconciliation deadline")
        peer.settimeout(remaining)

    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as peer:
        set_remaining(peer)
        peer.connect(str(address))
        set_remaining(peer)
        peer.sendall(message)
        peer.shutdown(socket.SHUT_WR)
        response = bytearray()
        while len(response) <= 64:
            set_remaining(peer)
            part = peer.recv(65 - len(response))
            if not part:
                break
            response.extend(part)
        if len(response) != 64:
            raise ValueError("invalid reconciliation response")
        key.verify(bytes(response), message)
        if monotonic() >= deadline:
            raise TimeoutError("reconciliation deadline")


def main(args):
    if sys.platform != "linux" or len(args) != 6:
        return 1
    directory = Path(args[0])
    try:
        message = request(*args[1:])
        key = pinned_key(directory)
        address = directory / SOCKET_NAME
        if not stat.S_ISSOCK(address.lstat().st_mode):
            return 1
        exchange(address, key, message)
    except (OSError, ValueError, InvalidSignature):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

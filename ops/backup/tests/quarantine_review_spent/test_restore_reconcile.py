"""Portable synthetic wire checks; the separate native proof runs restore.sh."""

import importlib.util
import json
from pathlib import Path
import socket
from types import SimpleNamespace

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


def load_client():
    source = Path(__file__).resolve().parents[2] / "restore_reconcile.py"
    spec = importlib.util.spec_from_file_location("restore_reconcile", source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


CLIENT = load_client()
BINDING = ("test_scope", "test_target", "7", "a" * 64, "b" * 64)


def test_request_is_canonical_domain_bound_and_fresh():
    first, second = (json.loads(CLIENT.request(*BINDING)) for _ in range(2))
    assert first.pop("nonce") != second.pop("nonce")
    assert first == second == {"purpose": CLIENT.PURPOSE, "result": "INDEPENDENTLY_RECONCILED",
                              "scope": BINDING[0], "target": BINDING[1], "sequence": BINDING[2],
                              "checkpoint_sha256": BINDING[3], "backup_sha256": BINDING[4]}


@pytest.mark.parametrize(("field", "invalid"), [(0, ""), (1, "x\ny"), (2, "01"), (3, "g" * 64), (4, "a" * 63)])
def test_reject_invalid_binding(field, invalid):
    query = list(BINDING)
    query[field] = invalid
    with pytest.raises(ValueError, match="invalid reconciliation binding"):
        CLIENT.request(*query)


@pytest.mark.parametrize("scenario", ["fresh", "stale", "late"])
def test_signed_exchange_over_independent_transport(monkeypatch, scenario):
    # Native Linux proof separately uses a real AF_UNIX listener and pin file.
    key = Ed25519PrivateKey.generate()
    message = CLIENT.request(*BINDING)
    previous = CLIENT.request(*BINDING)
    signature = key.sign(previous if scenario == "stale" else message)
    chunks = iter((signature[:31], signature[31:], b""))
    now = [0.0]
    sent = []
    monkeypatch.setattr(CLIENT, "monotonic", lambda: now[0])

    class ConnectedPeer:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def connect(self, _):
            pass

        def settimeout(self, seconds):
            assert 0 < seconds <= CLIENT.WINDOW

        def sendall(self, data):
            sent.append(data)

        def shutdown(self, mode):
            assert mode == socket.SHUT_WR

        def recv(self, limit):
            part = next(chunks)
            assert len(part) <= limit
            if scenario == "late" and not part:
                now[0] = CLIENT.WINDOW
            return part

    transport = SimpleNamespace(AF_UNIX=1, SOCK_STREAM=socket.SOCK_STREAM,
                                SHUT_WR=socket.SHUT_WR, socket=lambda *_: ConnectedPeer())
    monkeypatch.setattr(CLIENT, "socket", transport)
    args = ("unused", key.public_key(), message)
    if scenario == "fresh":
        CLIENT.exchange(*args)
    elif scenario == "stale":
        with pytest.raises(InvalidSignature):
            CLIENT.exchange(*args)
    else:
        with pytest.raises(TimeoutError):
            CLIENT.exchange(*args)
    assert sent == [message]

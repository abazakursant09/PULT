"""Dedicated peer-UID authenticated synthetic replay protocol."""
import re
import time

from ops.backup.erasure_custodian import (
    IsolationError, SESSION_SECONDS, UnixAnchoredJournal, UnixCustodianServer,
    _head, _parse_head, _peer, _receive, _send, _state_files,
)
from ops.backup.erasure_journal import JournalError
from ops.backup.erasure_replay_fence import FencedReplayCustodian, Reservation, SCOPE

_WIRE_FIELDS = {"token", "head", "revision", "binding"}


def _wire(receipt):
    return {"token": receipt.token, "head": _head(receipt.head),
            "revision": receipt.revision, "binding": receipt.binding}


def _receipt(value):
    if type(value) is not dict or set(value) != _WIRE_FIELDS:
        raise IsolationError("invalid replay fence response")
    return Reservation(value["token"], _parse_head(value["head"]), value["revision"],value["binding"])


class UnixReplayFenceServer(UnixCustodianServer):
    """No append/current/release operations on this socket."""

    def __init__(self, custodian, socket_path, *, operator_uid, expected_binding):
        if type(custodian) is not FencedReplayCustodian or type(expected_binding) is not str or (
                not re.fullmatch("[a-f0-9]{64}", expected_binding)):
            raise IsolationError("trusted replay socket configuration required")
        self.expected_binding = expected_binding
        super().__init__(custodian, socket_path, writer_uid=operator_uid)

    def _session(self, connection):
        deadline = time.monotonic() + SESSION_SECONDS
        try:
            _peer(connection, self.writer_uid)
            _state_files(self.custodian, self.uid)
            message = _receive(connection, deadline)
            if message.get("op") == "reserve_replay":
                self.binding.check(message, {"op", "token", "head", "binding"})
                if message["binding"] != self.expected_binding:
                    raise IsolationError("unapproved replay target")
                receipt = self.custodian.reserve(_parse_head(message["head"]), message["token"],
                                                 message["binding"])
            elif message.get("op") in ("verify_replay", "start_replay"):
                self.binding.check(message, {"op", "receipt"})
                supplied = _receipt(message["receipt"])
                if supplied.binding != self.expected_binding:
                    raise IsolationError("unapproved replay target")
                if message["op"] == "start_replay":
                    receipt = self.custodian.start_once(supplied)
                    _send(connection, self.binding.wrap(status="REPLAY_START_GRANTED", receipt=_wire(receipt)), deadline)
                    return
                receipt = self.custodian.require_held(supplied)
            else:
                raise IsolationError("unsupported replay operation")
            _send(connection, self.binding.wrap(status="REPLAY_FENCE_HELD", receipt=_wire(receipt)), deadline)
        except (JournalError, OSError, UnicodeError, ValueError, TypeError):
            return  # ambiguous reserve -> no automatic retry or release


class UnixReplayFenceClient:
    def __init__(self, socket_path, *, custodian_uid, generation, location):
        self._client = UnixAnchoredJournal(socket_path, custodian_uid=custodian_uid,
                                          scope=SCOPE, generation=generation, location=location, writer=None)

    def _exchange(self, *, expected_status="REPLAY_FENCE_HELD", **fields):
        try:
            with self._client._connect() as conn:
                result = self._client._exchange(conn,time.monotonic()+SESSION_SECONDS,**fields)
                self._client.binding.check(result, {"status","receipt"})
                if result["status"] != expected_status:
                    raise IsolationError("replay fence is unconfirmed")
                return _receipt(result["receipt"])
        except OSError:
            raise IsolationError("replay fence is unconfirmed") from None

    def reserve(self, head, token, binding):
        receipt=self._exchange(op="reserve_replay",head=_head(head),token=token,binding=binding)
        if (receipt.head,receipt.token,receipt.binding)!=(head,token,binding):
            raise IsolationError("replay fence response mismatch")
        return receipt

    def require_held(self, receipt):
        if type(receipt) is not Reservation or self._exchange(op="verify_replay",receipt=_wire(receipt)) != receipt:
            raise IsolationError("replay fence receipt mismatch")

    def start_once(self, receipt):
        if type(receipt) is not Reservation or self._exchange(
                expected_status="REPLAY_START_GRANTED", op="start_replay", receipt=_wire(receipt)) != receipt:
            raise IsolationError("replay start is unconfirmed")

"""Synthetic proof of custody identity and freshness; no release capability."""
from dataclasses import asdict, dataclass
import json
from threading import Lock
from time import monotonic
from uuid import uuid4

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

if __package__:
    from .quarantine_exit_dry_run import Evidence, Scope, valid_nonce, valid_scope
else:
    from quarantine_exit_dry_run import Evidence, Scope, valid_nonce, valid_scope

PURPOSE = "pult.synthetic.quarantine.custody-review.v1"
RESULT = "CURRENT_INDEPENDENT_HEAD"
RECOVERY_PURPOSE = "pult.synthetic.quarantine.post-restore-review.v1"
RECOVERY_RESULT = "INDEPENDENTLY_RECONCILED_AFTER_RESTORE"
_RESULTS={PURPOSE:RESULT,RECOVERY_PURPOSE:RECOVERY_RESULT}


@dataclass(frozen=True)
class Challenge:
    nonce: str
    scope: Scope


def payload(challenge, *, purpose=PURPOSE):
    if type(challenge) is not Challenge or not valid_nonce(challenge.nonce) or not valid_scope(challenge.scope):
        raise ValueError("invalid challenge")
    if type(purpose) is not str or purpose not in _RESULTS:
        raise ValueError("unknown challenge domain")
    return json.dumps({"purpose":purpose,"nonce":challenge.nonce,"scope":asdict(challenge.scope),
                       "result":_RESULTS[purpose]},sort_keys=True,separators=(",",":"),ensure_ascii=True).encode("ascii")


def attest(key, challenge, held_scope, *, purpose=PURPOSE):
    """Synthetic witness: caller supplies scope from its own held, immutable state."""
    data=payload(challenge,purpose=purpose)
    if not valid_scope(held_scope) or held_scope!=challenge.scope:
        raise ValueError("custodian cannot confirm exact held state")
    return key.sign(data)


class Reviewer:
    """Pin a public key once, issue one local challenge at a time; restart denies old replies."""
    def __init__(self, pinned_public_key, *, clock=monotonic, ttl=15, purpose=PURPOSE):
        self._key=Ed25519PublicKey.from_public_bytes(pinned_public_key)
        if type(ttl) is not int or not 0<ttl<=60:
            raise ValueError("invalid challenge ttl")
        if type(purpose) is not str or purpose not in _RESULTS:
            raise ValueError("unknown challenge domain")
        self._clock,self._ttl=clock,ttl
        self._purpose=purpose
        self._pending=None
        self._lock=Lock()

    def issue(self, scope):
        if not valid_scope(scope):
            raise ValueError("invalid expected scope")
        with self._lock:
            challenge=Challenge(str(uuid4()),scope)
            now=self._clock()
            self._pending=(challenge,now,now+self._ttl)
            return challenge

    def verify(self, challenge, signature, *, expected_scope):
        with self._lock:
            if (type(challenge) is not Challenge or not valid_scope(challenge.scope)
                    or not valid_nonce(challenge.nonce) or not valid_scope(expected_scope)
                    or self._pending is None or self._pending[0]!=challenge):
                return None
            _,issued,expires=self._pending
            now=self._clock()
            if not issued<=now<expires or expected_scope!=challenge.scope:
                self._pending=None
                return None
            if type(signature) is not bytes or len(signature)!=64:
                return None
            try:
                self._key.verify(signature,payload(challenge,purpose=self._purpose))
            except InvalidSignature:
                return None
            self._pending=None
            return Evidence(challenge.scope,challenge.nonce,_RESULTS[self._purpose])

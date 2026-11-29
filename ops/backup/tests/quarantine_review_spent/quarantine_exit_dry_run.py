"""Offline policy prototype. No database connection or release authority."""

from dataclasses import dataclass
import re
from uuid import UUID


@dataclass(frozen=True)
class Scope:
    cluster: str
    database_oid: str
    operation: str
    archive_sha256: str
    catalogue_sha256: str
    journal_sequence: int
    journal_sha256: str


def valid_scope(scope):
    if type(scope) is not Scope:
        return False
    for name, digits in (("cluster",20),("database_oid",10)):
        value=getattr(scope,name)
        if type(value) is not str or not re.fullmatch(rf"[1-9][0-9]{{0,{digits-1}}}",value):
            return False
    if int(scope.cluster)>=2**64 or int(scope.database_oid)>=2**32:
        return False
    for name in ("archive_sha256","catalogue_sha256","journal_sha256"):
        value=getattr(scope,name)
        if type(value) is not str or not re.fullmatch(r"[a-f0-9]{64}",value):
            return False
    return (valid_nonce(scope.operation) and type(scope.journal_sequence) is int
            and 0<scope.journal_sequence<2**63)


def valid_nonce(value):
    if type(value) is not str:
        return False
    try:
        parsed=UUID(value)
    except ValueError:
        return False
    return str(parsed)==value and parsed.version==4


@dataclass(frozen=True)
class Evidence:
    scope: Scope
    review_nonce: str
    result: str


EXPECTED = (
    ("restore", "VERIFIED_IN_QUARANTINE"),
    ("journal", "CURRENT_INDEPENDENT_HEAD"),
    ("barriers", "FENCE_HELD_AND_CONNECTIONS_REFUSED"),
    ("commit", "COMMITTED_REVIEW_ONLY"),
    ("integrity", "ERASED_ABSENT_AND_OTHER_DATA_UNCHANGED"),
)


def assess(scope, current_review_nonce, evidence):
    """Check already-verified evidence shape. Does not authenticate or issue a permit."""
    failures=[]
    if not valid_scope(scope) or not valid_nonce(current_review_nonce):
        failures.append("invalid_review_context")
    if type(evidence) is not dict or any(type(kind) is not str for kind in evidence):
        failures.append("invalid_evidence_set")
        evidence={}
    elif set(evidence)-{name for name,_ in EXPECTED}:
        failures.append("unrecognized_evidence")
    for name,status in EXPECTED:
        item=evidence.get(name)
        if type(item) is not Evidence:
            failures.append(name+":missing_or_invalid")
        elif not valid_scope(item.scope) or item.scope!=scope:
            failures.append(name+":scope_mismatch")
        elif not valid_nonce(item.review_nonce) or item.review_nonce!=current_review_nonce:
            failures.append(name+":different_review")
        elif type(item.result) is not str or item.result!=status:
            failures.append(name+":not_confirmed")
    return {"technical_evidence":"HOLD" if failures else "READY_FOR_SEPARATE_REVIEW",
            "reasons":tuple(failures),"release_authorized":False}

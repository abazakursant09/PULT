"""Synthetic COMMIT reconciliation. No retry or release."""
from dataclasses import asdict, dataclass
import asyncio
import json
import os
from pathlib import Path
import re
import stat

from ops.backup.erasure_journal import JournalError, canonical
from ops.backup.erasure_quarantine_replay import DATABASE, ReplayBlocked, replay_binding, replay_with_fence, require, uuid4
from ops.backup.erasure_replay_fence import Reservation
from ops.backup.erasure_replay_fence_ipc import UnixReplayFenceClient

ADMIN = """
SELECT current_database()='postgres' AND current_setting('listen_addresses')=''
 AND inet_server_addr() IS NULL AND NOT pg_is_in_recovery()
 AND (SELECT system_identifier::text FROM pg_control_system())=$1
 AND EXISTS (SELECT FROM pg_database WHERE datname=$2 AND oid::text=$3 AND NOT datallowconn)
 AND NOT EXISTS (SELECT FROM pg_stat_activity WHERE datname=$2)
"""
XID = re.compile(r"[1-9][0-9]{0,19}\Z")


@dataclass(frozen=True, repr=False)
class Attempt:
    operation: str
    binding: str
    sequence: int
    digest: str
    revision: int
    xid: str


class AttemptLog:
    """Private directory outside application/backup; never overwrites or deletes receipts."""

    def __init__(self,path):
        self.path=Path(path)
        require(self.path.is_absolute() and ".." not in self.path.parts,"private_attempt_directory_required")

    def _directory(self):
        fd=os.open(self.path,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
        try:
            info=os.fstat(fd)
            require(info.st_uid==os.geteuid() and stat.S_IMODE(info.st_mode)==0o700
                    and self.path.resolve(strict=True)==self.path,"private_attempt_directory_required")
        except BaseException:
            os.close(fd)
            raise
        return fd

    @staticmethod
    def _name(operation):
        require(uuid4(operation),"invalid_operation")
        return operation+".json"

    def ensure_unused(self,operation):
        name=self._name(operation)
        try:
            fd=self._directory()
            try:
                os.stat(name,dir_fd=fd,follow_symlinks=False)
            except FileNotFoundError:
                return
            finally:
                os.close(fd)
        except OSError:
            raise ReplayBlocked("attempt_state_unavailable") from None
        raise ReplayBlocked("attempt_exists_reconcile_only")

    def record(self,attempt):
        name=self._name(attempt.operation)
        try:
            fd=self._directory()
            try:
                entry=os.open(name,os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW|os.O_WRONLY,0o600,dir_fd=fd)
                with os.fdopen(entry,"wb") as stored:
                    stored.write(canonical(asdict(attempt)))
                    stored.flush()
                    os.fsync(stored.fileno())
                os.fsync(fd)
            finally:
                os.close(fd)
        except FileExistsError:
            raise ReplayBlocked("attempt_exists_reconcile_only") from None
        except OSError:
            raise ReplayBlocked("attempt_storage_unconfirmed") from None

    def read(self,operation):
        name=self._name(operation)
        try:
            fd=self._directory()
            try:
                entry=os.open(name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
                with os.fdopen(entry,"rb") as stored:
                    info=os.fstat(stored.fileno())
                    require(stat.S_ISREG(info.st_mode) and stat.S_IMODE(info.st_mode)==0o600
                            and info.st_uid==os.geteuid() and info.st_nlink==1,"invalid_attempt_file")
                    data=stored.read(4097)
            finally:
                os.close(fd)
        except OSError:
            raise ReplayBlocked("attempt_state_unavailable") from None
        require(len(data)<=4096,"invalid_attempt_file")
        try:
            value=json.loads(data)
            require(canonical(value)==data,"invalid_attempt_file")
            record=Attempt(**value)
            require(type(record.sequence) is int and type(record.revision) is int and
                    type(record.xid) is str and XID.fullmatch(record.xid),"invalid_attempt_file")
            return record
        except (TypeError,ValueError,UnicodeError,RecursionError):
            raise ReplayBlocked("invalid_attempt_file") from None


def _attempt(authority,oid,operation,receipt,xid):
    require(type(receipt) is Reservation and uuid4(operation),"durable_fence_required")
    binding=replay_binding(authority,oid)
    require((receipt.token,receipt.head,receipt.binding)==(operation,authority.head,binding),
            "attempt_target_mismatch")
    return Attempt(operation,binding,receipt.head.sequence,receipt.head.digest,receipt.revision,xid)


async def replay_once(conn,body,authority,*,database_oid,operation_id,receipt,custodian,attempts):
    require(type(attempts) is AttemptLog,"private_attempt_log_required")
    await asyncio.to_thread(attempts.ensure_unused,operation_id)

    async def before_commit(held):
        xid=await held.fetchval("SELECT pg_current_xact_id()::text")
        require(type(xid) is str and XID.fullmatch(xid),"transaction_identity_unavailable")
        await asyncio.to_thread(attempts.record,_attempt(authority,database_oid,operation_id,receipt,xid))

    return await replay_with_fence(conn,body,authority,database_oid=database_oid,
        operation_id=operation_id,receipt=receipt,custodian=custodian,_before_commit=before_commit)


async def reconcile_commit(admin,authority,*,database_oid,operation_id,receipt,custodian,attempts):
    """Read a disposition through the offline maintenance DB, not the target."""
    require(type(custodian) is UnixReplayFenceClient and type(attempts) is AttemptLog,
            "durable_fence_and_attempt_required")
    observed=await asyncio.to_thread(attempts.read,operation_id)
    require(observed==_attempt(authority,database_oid,operation_id,receipt,observed.xid),
            "attempt_target_mismatch")
    try:
        await asyncio.to_thread(custodian.require_held,receipt)
    except (JournalError,OSError,ValueError):
        raise ReplayBlocked("durable_fence_unconfirmed") from None
    async with admin.transaction(readonly=True):
        require(await admin.fetchval(ADMIN,authority.cluster_id,DATABASE,database_oid),
                "maintenance_target_not_quarantined")
        status=await admin.fetchval("SELECT pg_xact_status($1::text::xid8)",observed.xid)
    disposition={"committed":"COMMITTED_REVIEW_ONLY","aborted":"ABORTED_REVIEW_ONLY"}.get(
        status,"UNKNOWN_REVIEW_ONLY")
    return {"disposition":disposition,"retry_authorized":False,"release_authorized":False}

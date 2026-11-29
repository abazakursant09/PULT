"""Synthetic admission model with an authority outside the journals' restore scope."""
import os
import stat

from independent_spent import exercise, _payload, _read_exact
from spent_marker import StorePin


def inspect_external(path,pin,operation,binding,*,write=False,at_stage=None):
    """Pin the synthetic authority directory; only an exact enrolled record is admissible."""
    if type(pin) is not StorePin or type(write) is not bool or not hasattr(os,"O_NOFOLLOW"):
        return "UNKNOWN"
    import fcntl

    directory=-1
    try:
        expected=_payload(operation,binding)
        directory=os.open(path,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
        info=os.fstat(directory)
        if (StorePin(info.st_dev,info.st_ino,info.st_uid)!=pin or pin.uid!=os.geteuid()
                or stat.S_IMODE(info.st_mode)!=0o700):
            return "UNKNOWN"
        fcntl.flock(directory,(fcntl.LOCK_EX if write else fcntl.LOCK_SH)|fcntl.LOCK_NB)
        state, pending=operation+".state",operation+".transition"
        try:
            os.stat(pending,dir_fd=directory,follow_symlinks=False)
        except FileNotFoundError:
            pass
        else:
            return "UNKNOWN"
        if _read_exact(directory,state,b"SPENT "+expected,pin.uid):
            return "SPENT"
        if not _read_exact(directory,state,b"READY "+expected,pin.uid):
            return "UNKNOWN"
        if not write:
            return "READY"
        fd=os.open(pending,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=directory)
        with os.fdopen(fd,"wb") as target:
            if at_stage is not None: at_stage("after_create")
            os.fchmod(target.fileno(),0o600)
            target.write(b"SPENT "+expected)
            target.flush()
            os.fsync(target.fileno())
        os.fsync(directory)
        if at_stage is not None: at_stage("after_pending_sync")
        os.replace(pending,state,src_dir_fd=directory,dst_dir_fd=directory)
        if at_stage is not None: at_stage("after_replace")
        os.fsync(directory)
        if at_stage is not None: at_stage("after_commit_sync")
        return "RECORDED" if _read_exact(directory,state,b"SPENT "+expected,pin.uid) else "UNKNOWN"
    except (OSError,ValueError):
        return "UNKNOWN"
    finally:
        if directory>=0:
            os.close(directory)


def exercise_with_external(operation,binding,primary,independent,external):
    """Spend externally before changing either recoverable journal. Never authorize release."""
    def verdict(value):
        return {"disposition":value,"release_authorized":False}

    try:
        _payload(operation,binding)
        status=external(operation,binding,False)
        if status=="SPENT":
            return verdict("HOLD_EXTERNAL_SPENT")
        if status!="READY":
            return verdict("HOLD_EXTERNAL_UNAVAILABLE")
        ready=(primary(operation,binding,False),independent(operation,binding,False))
        if ready!=("READY","READY"):
            return verdict("HOLD_JOURNALS_NOT_READY")
    except (OSError,RuntimeError,ValueError):
        return verdict("HOLD_STATE_UNAVAILABLE")

    try:
        # A stale READY observation alone cannot win the conditional durable write.
        if external(operation,binding,True)!="RECORDED":
            return verdict("HOLD_EXTERNAL_WRITE_UNCONFIRMED")
    except (OSError,RuntimeError,ValueError):
        return verdict("HOLD_EXTERNAL_WRITE_UNCONFIRMED")

    # The external record remains SPENT even if this returns HOLD or the caller exits.
    return exercise(operation,binding,primary,independent)

"""Two independent synthetic spent stores. No release command, connection, or real permit."""
import os
import re
import stat

from quarantine_exit_dry_run import valid_nonce
from spent_marker import StorePin


def _payload(operation,binding):
    if not valid_nonce(operation) or type(binding) is not str or not re.fullmatch("[a-f0-9]{64}",binding):
        raise ValueError("invalid synthetic binding")
    return (operation+":"+binding+"\n").encode("ascii")


def _is_private(info,uid,mode):
    return info.st_uid==uid and stat.S_IMODE(info.st_mode)==mode


def _read_exact(directory,name,expected,uid):
    fd=os.open(name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=directory)
    with os.fdopen(fd,"rb") as incoming:
        info=os.fstat(incoming.fileno())
        return (stat.S_ISREG(info.st_mode) and _is_private(info,uid,0o600) and info.st_nlink==1
                and incoming.read(len(expected)+1)==expected)


def inspect_or_spend(path,pin,operation,binding,*,write=False):
    """Called under that store's UID. Missing enrolment never becomes READY."""
    if type(pin) is not StorePin or not hasattr(os,"O_NOFOLLOW"):
        return "UNKNOWN"
    if write is not False and write is not True and write not in ("prepare","finish"):
        return "UNKNOWN"
    directory=-1
    try:
        expected=_payload(operation,binding)
        directory=os.open(path,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
        info=os.fstat(directory)
        if StorePin(info.st_dev,info.st_ino,info.st_uid)!=pin or pin.uid!=os.geteuid() or not _is_private(info,pin.uid,0o700):
            return "UNKNOWN"
        if not _read_exact(directory,operation+".ready",b"READY "+expected,pin.uid):
            return "UNKNOWN"
        try:
            spent=_read_exact(directory,operation+".spent",b"SPENT "+expected,pin.uid)
        except FileNotFoundError:
            pass
        else:
            return "SPENT" if spent else "UNKNOWN"
        try:
            prepared=_read_exact(directory,operation+".intent",b"PREPARED "+expected,pin.uid)
            if not prepared:
                return "UNKNOWN"
        except FileNotFoundError:
            prepared=False
        if write is False:
            return "PREPARED" if prepared else "READY"
        if (write=="finish")!=prepared:
            return "UNKNOWN"
        suffix,prefix=(".intent",b"PREPARED ") if write=="prepare" else (".spent",b"SPENT ")
        fd=os.open(operation+suffix,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=directory)
        with os.fdopen(fd,"wb") as marker:
            os.fchmod(marker.fileno(),0o600)
            marker.write(prefix+expected)
            marker.flush()
            os.fsync(marker.fileno())
        os.fsync(directory)
        return "RECORDED" if _read_exact(directory,operation+suffix,prefix+expected,pin.uid) else "UNKNOWN"
    except (OSError,ValueError):
        return "UNKNOWN"
    finally:
        if directory>=0:
            os.close(directory)


def exercise(operation,binding,primary,independent):
    """Persist a primary intent before any spend. Both confirmations precede success."""
    result={"disposition":"HOLD_STATE_UNAVAILABLE","release_authorized":False}
    try:
        _payload(operation,binding)
        a,b=primary(operation,binding,False),independent(operation,binding,False)
        if a not in ("READY","PREPARED","SPENT") or b not in ("READY","SPENT"):
            return result
        if a!=b:
            result["disposition"]="HOLD_STATE_MISMATCH"
        elif a=="SPENT":
            result["disposition"]="HOLD_ALREADY_SPENT"
        else:
            result["disposition"]="HOLD_WRITE_UNCONFIRMED"
            if (primary(operation,binding,"prepare")=="RECORDED"
                    and independent(operation,binding,True)=="RECORDED"
                    and primary(operation,binding,"finish")=="RECORDED"):
                result["disposition"]="SIMULATION_RECORDED"
    except (OSError,ValueError,RuntimeError):
        pass
    return result

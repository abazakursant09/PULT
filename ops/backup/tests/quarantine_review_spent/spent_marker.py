"""Synthetic authoritative spent marker outside the recoverable operator state."""
from dataclasses import dataclass
import os
from pathlib import Path
import stat

from quarantine_exit_dry_run import valid_nonce


@dataclass(frozen=True)
class StorePin:
    device: int
    inode: int
    uid: int


def store_pin(path):
    info=Path(path).lstat()
    if not stat.S_ISDIR(info.st_mode) or stat.S_IMODE(info.st_mode)!=0o700:
        raise ValueError("private synthetic directory required")
    return StorePin(info.st_dev,info.st_ino,info.st_uid)


def consume_once(path, pin, operation, *, after_create=None):
    """Exclusive create, durable before acknowledgement. Missing state is never initialized."""
    if type(pin) is not StorePin or not valid_nonce(operation) or not hasattr(os,"O_NOFOLLOW"):
        return False
    directory=-1
    try:
        directory=os.open(path,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
        info=os.fstat(directory)
        if (StorePin(info.st_dev,info.st_ino,info.st_uid)!=pin or info.st_uid!=os.geteuid()
                or stat.S_IMODE(info.st_mode)!=0o700):
            return False
        # Existence consumes the permit even if an interruption leaves the file empty.
        # Name derives from the immutable operation, not from a challenge or local receipt.
        fd=os.open(operation+".spent",os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=directory)
        with os.fdopen(fd,"wb") as output:
            if after_create is not None:
                after_create()  # Synthetic fault injection, before any acknowledgement.
            output.write(b"SYNTHETIC_SHADOW_SPENT\n")
            output.flush()
            os.fsync(output.fileno())
        os.fsync(directory)
        return True
    except OSError:
        return False
    finally:
        if directory>=0:
            os.close(directory)

"""Offline archive entry points; share account bindings and revisions with 209."""
from pathlib import Path

if __package__:
    from .archive209 import restore209, save209
else:
    from archive209 import restore209, save209


def save214(path: Path, account: str, values: dict[str, str]) -> int:
    return save209(path, account, values)


def restore214(path: Path, account: str) -> dict[str, str]:
    return restore209(path, account)

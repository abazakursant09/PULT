"""Offline optimistic history for a single authenticated client session."""
from pathlib import Path
from threading import Lock

if __package__:
    from .history389 import History389
else:
    from history389 import History389


class Host449:
    def __init__(self, path: Path, uid: str | int, shops: list[tuple[str, str, str]]):
        self._history = History389(path, uid, shops)
        self._seen: dict[str, int] = {}
        self._lock = Lock()

    def read(self) -> dict[str, str]:
        with self._lock:
            values = {}
            revisions = {}
            # Only enumerate keys here. A writer may commit before read_item,
            # so always take BOTH the displayed value and token from read_item.
            for key in self._history.read():
                values[key], revisions[key] = self._history.read_item(key)
            self._seen = revisions
            return values

    def put(self, key: str, value: str) -> int:
        with self._lock:
            # A conflict never refreshes the token behind the seller's back.
            revision = self._history.put(key, value, expected=self._seen.get(key, 0))
            self._seen[key] = revision
            return revision

    def close(self) -> None:
        with self._lock:
            self._history.close()
            self._seen.clear()

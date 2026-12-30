"""Local finance sessions. The host supplies a dedicated SQLite file and resolver."""
from pathlib import Path
from threading import Lock

from .host449 import Host449


_DENIED = 'Сеанс завершён или доступ изменился. Войдите снова.'


def _identity(resolve, token):
    try:
        identity = resolve(token)
        if not isinstance(identity, tuple) or len(identity) != 2:
            raise PermissionError
        uid, shops = identity
        if not (type(uid) is int and uid > 0 or
                type(uid) is str and uid and uid.strip() == uid):
            raise PermissionError
        if not isinstance(shops, list) or not shops:
            raise PermissionError
        # Snapshot mutable registries; order alone is not a scope change.
        rows = tuple(shops)
        if not all(type(row) is tuple and len(row) == 3 and
                   all(type(v) is str and v and v.strip() == v for v in row)
                   for row in rows):
            raise PermissionError
        if len({row[0] for row in rows}) != len(rows):
            raise PermissionError
        return uid, tuple(sorted(rows))
    except Exception:
        raise PermissionError(_DENIED) from None


class FinanceService:
    def __init__(self, path, resolve):
        if not callable(resolve):
            raise TypeError('Нужна проверка сеанса.')
        if not isinstance(path, (str, Path)) or not str(path).strip():
            raise ValueError('Укажите отдельный файл SQLite для финансов.')
        file = Path(path)
        if (str(file).lower().startswith('file:') or file.name in ('', ':memory:')
                or file.is_symlink() or (file.exists() and not file.is_file())):
            raise ValueError('Укажите отдельный файл SQLite для финансов.')
        self._path = file.resolve()
        self._resolve = resolve

    def connect(self, token):
        return _Device(self._path, self._resolve, token)


class _Device:
    def __init__(self, path, resolve, token):
        self._lock = Lock()
        self._resolve = resolve
        self._token = token
        self._scope = _identity(resolve, token)
        uid, shops = self._scope
        self._host = Host449(path, uid, list(shops))

    def _checked(self):
        if self._host is None:
            raise PermissionError(_DENIED)
        try:
            if _identity(self._resolve, self._token) != self._scope:
                raise PermissionError(_DENIED)
        except PermissionError:
            self._close()
            raise
        return self._host

    def read(self) -> dict[str, str]:
        with self._lock:
            return self._checked().read()

    def put(self, key: str, value: str) -> int:
        with self._lock:
            return self._checked().put(key, value)

    def _close(self):
        host, self._host = self._host, None
        self._token = None
        if host is not None:
            host.close()

    def close(self) -> None:
        with self._lock:
            self._close()

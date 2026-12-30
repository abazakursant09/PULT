"""Database-independent validation for authenticated finance history."""
import json
from hashlib import sha256

from .archive209 import _account, _validate


def _bindings(uid: str, shops: list[tuple[str, str, str]]) -> set[tuple[str, str, str]]:
    _account(uid)
    if not isinstance(shops, list):
        raise ValueError('Нужен список доступных магазинов')
    stores = {}
    allowed = set()
    for row in shops:
        if not (isinstance(row, tuple) and len(row) == 3 and
                all(isinstance(v, str) and v and v.strip() == v for v in row)):
            raise ValueError('Неполные реквизиты магазина')
        store, market, external = row
        if stores.setdefault(store, row) != row:
            raise ValueError('Противоречивые реквизиты магазина')
        # History389 hashes the default JSON representation, including spaces.
        channel = sha256(json.dumps((uid, store, market, external), sort_keys=True).encode()).hexdigest()
        scope = sha256(('cost-v1:' + channel).encode()).hexdigest()
        allowed.add((scope, market, store))
    return allowed


def scopes570(uid: str, shops: list[tuple[str, str, str]]) -> set[str]:
    """Candidate scopes for filtering rows belonging to uid; empty means no access."""
    return {scope for scope, _, _ in _bindings(uid, shops)}


def check570(uid: str, shops: list[tuple[str, str, str]], key: str, value: str) -> str:
    """Return the verified scope for storage, never a scope supplied separately."""
    allowed = _bindings(uid, shops)
    try:
        binding = _validate(key, value)
    except (ValueError, TypeError, KeyError, IndexError, OverflowError, RecursionError):
        raise ValueError('Некорректный ключ или данные финансовой истории') from None
    if binding not in allowed:
        raise ValueError('История недоступна для этого магазина или площадки')
    return binding[0]

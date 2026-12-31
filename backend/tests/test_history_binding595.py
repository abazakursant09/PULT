"""Legacy primary stores: confirming a binding must preserve finance access."""
import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from finance569.check570 import check570, scopes570
from finance569.pg570 import put570, snapshot570, versions570
from finance569.principal import owned_history_stores570, owned_shops570
from test_keys580 import db as history_db  # noqa: F401 - SQLite history fixture
from test_store_binding585 import Account, CODE, ENV, Store, URL, pilot  # noqa: F401


@pytest.mark.parametrize("market", ["wildberries", "ozon"])
@pytest.mark.parametrize("target, status", [("7222", 409), ("7111", 200)])
def test_legacy_primary_history(pilot, history_db, monkeypatch, market, target, status):
    client, session, grant = pilot
    account = session.get(Account, "ashop")
    store = session.get(Store, "shop")
    account.marketplace = store.marketplace = market
    account.identity_status = "verified"
    account.external_account_id = "7111"
    session.commit()

    grant.update(marketplace=market, external_account_id="7111", external_store_id=target)
    monkeypatch.setenv(ENV, json.dumps([grant]))
    db = SimpleNamespace(execute=AsyncMock(side_effect=session.execute))
    owner = "seller"
    legacy = [("shop", market, "7111")]
    scope, = scopes570(owner, legacy)
    key = "owner239:" + json.dumps(
        [scope, market, "shop", "2026-01-01/2026-01-31"], separators=(",", ":")
    )
    value = '["125.50","10","0"]'
    saved = dict(value=value, revision=1)

    async def verify(external):
        session.expire_all()
        assert (account.identity_status, account.external_account_id) == ("verified", "7111")
        assert (store.store_key, store.external_store_id) == ("primary", external)
        assert await owned_history_stores570(db, owner) == [
            ("shop", "Demo", market, external, "7111")
        ]
        shops = await owned_shops570(db, owner)
        assert shops == legacy and scopes570(owner, shops) == {scope}
        assert check570(owner, shops, key, value) == scope
        assert await snapshot570(history_db, owner, shops) == {key: saved}
        assert await versions570(history_db, owner, shops, key) == [saved]
        for uid, bindings in (("other", await owned_shops570(db, "other")),
                              (owner, [("shop", market, "7222")])):
            assert scope not in scopes570(uid, bindings)
            assert await snapshot570(history_db, uid, bindings) == {}
            with pytest.raises(ValueError):
                check570(uid, bindings, key, value)
            with pytest.raises(ValueError):
                await versions570(history_db, uid, bindings, key)

    assert asyncio.run(put570(history_db, owner, legacy, key, value, 0)) == 1
    asyncio.run(verify(None))
    reply = client.post(URL, json={"code": CODE})
    assert reply.status_code == status
    if status == 200:
        assert reply.json() == {"bound": True}
    asyncio.run(verify(target if status == 200 else None))

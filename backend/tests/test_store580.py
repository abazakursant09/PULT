"""Synthetic store access through both finance entry points, SQLite in memory."""
import asyncio
import json
import sqlite3
from contextlib import closing
from hashlib import sha256
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import Request, Response
from sqlalchemy import create_engine

from finance569.check570 import check570
from finance569.principal import owned_shops570, principal
from finance569.routes570 import _access
from models.marketplace_account import MarketplaceAccount as Account
from models.marketplace_store import MarketplaceStore as Store
from models.workspace import Workspace


def test_store580(tmp_path, monkeypatch):
    from config import settings
    from tasks.native_finance.owner_pulse import dashboard, store_checks

    path = tmp_path / "synthetic.sqlite"
    monkeypatch.setattr(settings, "native_finance_history_path", str(path))
    monkeypatch.setattr(settings, "native_finance_preview_enabled", True)
    with create_engine("sqlite://").begin() as conn:
        for model in (Workspace, Account, Store):
            model.__table__.create(conn)
        for owner in ("seller", "other"):
            conn.execute(Workspace.__table__.insert().values(id="w-" + owner, owner_user_id=owner))

        def add(key, market, cabinet, external=None, *, owner="seller",
                status="active", verified="verified"):
            conn.execute(Account.__table__.insert().values(
                id=key, workspace_id="w-" + owner, marketplace=market,
                identity_status=verified, external_account_id=cabinet))
            conn.execute(Store.__table__.insert().values(
                id=key, label=key, marketplace_account_id=key, marketplace=market,
                store_key=key if market == "yandex" else "primary",
                external_store_id=external, status=status))

        add("wb", "wildberries", "wb-supplier")
        add("oz", "ozon", "7100")
        add("legacy", "ozon", "7101", "9901")
        add("ym", "yandex", "8000", "8001")
        add("keyless", "yandex", "8002")
        add("missing", "ozon", None)
        add("blank", "ozon", " ")
        add("foreign", "ozon", "7102", owner="other")
        add("old", "ozon", "7103", status="archived")
        add("pending", "ozon", "7104", verified="unverified")
        expected = {("wb", "wildberries", "wb-supplier"), ("oz", "ozon", "7100"),
                    ("legacy", "ozon", "9901"), ("ym", "yandex", "8001")}
        db = AsyncMock()
        db.execute.side_effect = conn.execute
        db.__aenter__.return_value = db
        user = SimpleNamespace(id="seller")
        request = Request({"type": "http", "method": "GET"})
        _, uid, shops = asyncio.run(_access(request, Response(), user, db))
        assert uid == user.id and set(shops) == expected
        with patch("finance569.principal.get_current_user", AsyncMock(return_value=user)):
            assert asyncio.run(principal("session=synthetic", lambda: db)) == (uid, shops)

        other = asyncio.run(owned_shops570(db, "other"))
        assert other == [("foreign", "ozon", "7102")]
        # A retained dashboard snapshot, not an XLSX import using a cabinet ID.
        with closing(sqlite3.connect(path)) as snapshots, snapshots:
            for binding in expected | set(other) | {("keyless", "yandex", "8002")}:
                channel = sha256(json.dumps([uid, *binding]).encode()).hexdigest()
                store_checks(snapshots, channel, "r1", {"periods": ["2026-05-01/2026-05-31"]},
                             {"insights": {"synthetic": {"status": "ok"}}})
        result = asyncio.run(dashboard(db, user))
        assert result and {row["id"] for row in result} == {row[0] for row in expected}
        assert asyncio.run(dashboard(db, SimpleNamespace(id="other"))) is None
        for store, market, identity in expected:
            channel = sha256(json.dumps([uid, store, market, identity]).encode()).hexdigest()
            scope = sha256(("cost-v1:" + channel).encode()).hexdigest()
            pulse = next(row for row in result if row["id"] == store)
            assert pulse["costScope"] == scope and pulse["market"] == market
            key = "cost82:" + json.dumps([scope, market, store], separators=(",", ":"))
            assert check570(uid, shops, key, "{}") == scope
            with pytest.raises(ValueError):
                check570("other", other, key, "{}")
            with pytest.raises(ValueError):
                check570(uid, [(store, market, "changed")], key, "{}")


@pytest.mark.parametrize("market", ["wildberries", "ozon"])
def test_xlsx_still_requires_real_store_id(monkeypatch, market):
    from routers import native_finance

    monkeypatch.setattr(native_finance.settings, "native_finance_preview_enabled", True)
    store = SimpleNamespace(marketplace=market, external_store_id=None, store_key="primary")
    account = SimpleNamespace(identity_status="verified", external_account_id="7100")
    owned = AsyncMock(return_value=(store, account))
    router = native_finance.build_preview_router(
        get_db=lambda: None, get_current_user=lambda: None, owned_active_store=owned,
        intake_builder=AsyncMock(side_effect=AssertionError("unexpected XLSX processing")))
    endpoints = {route.name: route.endpoint for route in router.routes}
    args = dict(store_id="local", response=Response(), db=AsyncMock(), user=SimpleNamespace(id="seller"))
    available = asyncio.run(endpoints["availability"](**args))
    assert available["needsBinding"] and "externalStoreId" not in available
    request = Request({"type": "http", "method": "POST", "headers": []})
    refusal = asyncio.run(endpoints["preview"](request=request, **args))
    assert refusal.status_code == 409
    assert json.loads(refusal.body)["reason"] == "store_id_not_configured"

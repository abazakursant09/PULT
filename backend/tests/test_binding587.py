"""Opt-in: PG_BIN_573 + frontend/scripts on PYTHONPATH. Never use an existing DB."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import time
from uuid import uuid4

import pytest


@pytest.mark.skipif(not os.getenv("PG_BIN_573"), reason="requires disposable PostgreSQL tools")
def test_binding587(monkeypatch):
    from pg570 import SUFFIX, _bin_dir, _private_pid

    tools = _bin_dir()
    root = Path(__file__).resolve().parents[2] / "output" / "bind587"
    assert root.resolve() == root
    root.mkdir(parents=True, exist_ok=True)
    for key in list(os.environ):
        if key.upper().startswith("PG") or key.upper().endswith("DATABASE_URL"):
            monkeypatch.delenv(key)
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("SECRET_KEY", secrets.token_hex(40))
    monkeypatch.delenv("STORE_BINDINGS_585_JSON", raising=False)
    with tempfile.TemporaryDirectory(dir=root) as folder:
        work = Path(folder)
        data = work / "pg"
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        password = secrets.token_hex(32)
        with tempfile.NamedTemporaryFile(dir=work, mode="w", delete=False) as pw:
            pw.write(password + "\n")
        try:
            subprocess.run([tools / ("initdb" + SUFFIX), "-D", data, "-U", "pilot587",
                            "--pwfile=" + pw.name, "-A", "scram-sha-256", "--no-sync",
                            "-E", "UTF8", "--locale=C"], check=True)
        finally:
            Path(pw.name).unlink(missing_ok=True)
        ctl = [tools / ("pg_ctl" + SUFFIX), "-D", data, "-w"]
        subprocess.run([*ctl, "-l", work / "postgres.log", "-o",
                        f"-h 127.0.0.1 -p {port} -c unix_socket_directories=", "start"], check=True)
        pid = _private_pid(data, port)
        try:
            url = f"postgresql+asyncpg://pilot587:{password}@127.0.0.1:{port}/postgres"
            monkeypatch.setenv("DATABASE_URL", url)
            asyncio.run(_exercise(url, monkeypatch))
        finally:
            if _private_pid(data, port) == pid:
                subprocess.run([*ctl, "-m", "fast", "stop"], check=True)


async def _exercise(url, monkeypatch):
    from fastapi import FastAPI
    from httpx import ASGITransport, AsyncClient
    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
    from auth_cookie import cookie_name
    from config import settings
    from models.workspace import Workspace
    from routers import marketplace_accounts as routes
    from services.session_jwt import encode

    engine = create_async_engine(url)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    owner, stranger = str(uuid4()), str(uuid4())
    monkeypatch.setattr(settings, "secret_key", secrets.token_hex(40))
    monkeypatch.setattr(settings, "algorithm", "HS256")

    async def private_db():
        async with factory() as session:
            yield session

    def cookie(uid):
        token = encode({"sub": uid, "ver": 0, "exp": int(time.time()) + 600},
                       settings.secret_key, algorithm=settings.algorithm)
        return {cookie_name(): token}

    app = FastAPI()
    app.include_router(routes.router, prefix="/api")
    app.dependency_overrides[routes.get_db] = private_db
    transport = ASGITransport(app=app)
    try:
        async with engine.begin() as conn:
            version = int(await conn.scalar(text("SHOW server_version_num")))
            assert version // 10000 == 16, f"Expected PostgreSQL 16, got {version}"
            print("PostgreSQL", await conn.scalar(text("SHOW server_version")))
            for model in (routes.User, Workspace, routes.MarketplaceAccount,
                          routes.MarketplaceStore, routes.MarketplaceConnection):
                await conn.run_sync(model.__table__.create)
            for uid in (owner, stranger):
                await conn.execute(routes.User.__table__.insert().values(
                    id=uid, email=uid+"@example.invalid", name="Synthetic", hashed_password="disabled"))
                await conn.execute(Workspace.__table__.insert().values(owner_user_id=uid))

        base = "http://127.0.0.1/api/"
        async with (AsyncClient(transport=transport, base_url=base, cookies=cookie(owner)) as client,
                    AsyncClient(transport=transport, base_url=base, cookies=cookie(stranger)) as other):
            records = []
            expected = {}
            for market in ("wildberries", "ozon", "yandex"):
                created = await client.post("marketplace-accounts", json={"marketplace": market, "label": market})
                assert created.status_code == 201
                account = created.json()
                assert account["identity_status"] == "unverified"
                cabinet = "synthetic-" + market
                expected[market] = {}
                for index in range(2 if market == "yandex" else 1):
                    if market == "yandex":
                        endpoint = f"marketplace-accounts/{account['id']}/stores"
                        assert (await other.post(endpoint, json={"label": "foreign"})).status_code == 404
                        added = await client.post(endpoint, json={"label": f"Campaign {index}"})
                        assert added.status_code == 201
                        store = added.json()
                    else:
                        store, = account["stores"]
                    assert store["external_store_id"] is None
                    sid = store["id"]
                    path = f"marketplace-stores/{sid}/confirm-binding"
                    code = secrets.token_urlsafe(32)
                    body = {"code": code}
                    assert (await client.post(path, json=body)).status_code == 403
                    external = str(7100 + len(records))
                    grant = dict(owner_user_id=owner, store_id=sid, marketplace=market,
                                 external_account_id=cabinet, external_store_id=external,
                                 code_sha256=hashlib.sha256(code.encode()).hexdigest(),
                                 expires_at=int(time.time()) + 600)
                    if index:
                        wrong = dict(grant, external_account_id="another-cabinet")
                        monkeypatch.setenv("STORE_BINDINGS_585_JSON", json.dumps(records + [wrong]))
                        assert (await client.post(path, json=body)).status_code == 409
                    records.append(grant)
                    monkeypatch.setenv("STORE_BINDINGS_585_JSON", json.dumps(records))
                    assert (await other.post(path, json=body)).status_code == 404
                    replies = await asyncio.gather(client.post(path, json=body), client.post(path, json=body))
                    assert sorted(r.status_code for r in replies) == [200, 409]
                    assert next(r for r in replies if r.status_code == 200).json() == {"bound": True}
                    assert (await client.post(path, json=body)).status_code == 409
                    assert (await other.post(path, json=body)).status_code == 404
                    expected[market][sid] = external
                    print(market, index + 1, "created=201 missing=403 foreign=404 race=200/409 replay=409")

            listing = "marketplace-accounts?include_stores=true"
            assert (await other.get(listing)).json() == []
            accounts = (await client.get(listing)).json()
            assert len(accounts) == 3
            for account in accounts:
                market = account["marketplace"]
                assert account["external_account_id"] == "synthetic-" + market
                assert account["identity_status"] == "verified" and not account["has_connection"]
                assert {s["id"]: s["external_store_id"] for s in account["stores"]} == expected[market]
            print("PASS 3 cabinets, 4 distinct bindings, no API connections")
            # The second owner still has an empty workspace after the isolation checks.
            await _create_while_binding(engine, factory, other, stranger, monkeypatch)
    finally:
        await engine.dispose()


async def _create_while_binding(engine, factory, client, uid, monkeypatch):
    """Keep the workspace FK lock while a different store is being confirmed."""
    from sqlalchemy import event
    from sqlalchemy.util import await_only
    from finance569.check570 import scopes570
    from finance569.principal import owned_shops570
    from models.marketplace_account import MarketplaceAccount

    endpoint = "marketplace-accounts"
    response = await client.post(endpoint, json={"marketplace": "ozon", "label": "Existing"})
    assert response.status_code == 201
    account = response.json()
    store, = account["stores"]
    async with factory.begin() as db:
        existing = await db.get(MarketplaceAccount, account["id"])
        existing.external_account_id = "7111"
        existing.identity_status = "verified"
    async with factory() as db:
        before = scopes570(uid, await owned_shops570(db, uid))

    code = secrets.token_urlsafe(32)
    # Verified Ozon primary already uses the cabinet ID as its history identity.
    grant = dict(owner_user_id=uid, store_id=store["id"], marketplace="ozon",
                 external_account_id="7111", external_store_id="7111",
                 code_sha256=hashlib.sha256(code.encode()).hexdigest(), expires_at=int(time.time()) + 600)
    monkeypatch.setenv("STORE_BINDINGS_585_JSON", json.dumps([grant]))
    inserted, locked = asyncio.Event(), asyncio.Event()

    def schedule(conn, cursor, statement, params, context, many):
        # Both barriers are AFTER successful SQL, never inferred from timing.
        if statement.startswith("INSERT INTO marketplace_accounts"):
            inserted.set()
            await_only(asyncio.wait_for(locked.wait(), 10))
        elif statement.startswith("LOCK TABLE marketplace_stores"):
            locked.set()

    async def confirm():
        await asyncio.wait_for(inserted.wait(), 10)
        return await client.post(f"marketplace-stores/{store['id']}/confirm-binding", json={"code": code})

    event.listen(engine.sync_engine, "after_cursor_execute", schedule)
    try:
        created, bound = await asyncio.wait_for(asyncio.gather(
            client.post(endpoint, json={"marketplace": "wildberries", "label": "Concurrent"}),
            confirm(), return_exceptions=True), 30)
    finally:
        event.remove(engine.sync_engine, "after_cursor_execute", schedule)
    for reply in (created, bound):
        if isinstance(reply, BaseException):
            raise reply
    assert inserted.is_set() and locked.is_set()
    assert created.status_code == 201 and bound.status_code == 200 and bound.json() == {"bound": True}
    listing = await client.get(endpoint + "?include_stores=true")
    assert listing.status_code == 200
    accounts = {row["id"]: row for row in listing.json()}
    assert set(accounts) == {account["id"], created.json()["id"]}
    new_store, = accounts[created.json()["id"]]["stores"]
    assert new_store["id"] != store["id"] and new_store["external_store_id"] is None
    confirmed, = accounts[account["id"]]["stores"]
    assert accounts[account["id"]]["external_account_id"] == "7111"
    assert confirmed["id"] == store["id"] and confirmed["external_store_id"] == "7111"
    async with factory() as db:
        after = scopes570(uid, await owned_shops570(db, uid))
    assert before and before <= after
    print("PASS concurrent cabinet creation=201 and store confirmation=200; scope preserved")

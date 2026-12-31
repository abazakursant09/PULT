"""In-process HTTP requests; synthetic SQLite only."""
import hashlib
import json
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, update
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from routers import marketplace_accounts as router
from models.workspace import Workspace

Store = router.MarketplaceStore
Account = router.MarketplaceAccount
ENV = "STORE_BINDINGS_585_JSON"
URL = "/api/marketplace-stores/shop/confirm-binding"
CODE = "synthetic-only-" + "x" * 32


def test_reissue_never_revives_older_code(monkeypatch):
    from services import store_binding585 as service

    key = ("seller", "shop", "ozon")
    clock = SimpleNamespace(now=1000)
    monkeypatch.setattr(service, "time", SimpleNamespace(time=lambda: clock.now))
    old = dict(owner_user_id="seller", store_id="shop", marketplace="ozon",
               external_account_id="old", external_store_id="7100", expires_at=1600,
               code_sha256=hashlib.sha256(CODE.encode()).hexdigest())
    new_code = "y" * 43
    new = dict(old, external_account_id="new", external_store_id="7200", expires_at=1060,
               code_sha256=hashlib.sha256(new_code.encode()).hexdigest())
    monkeypatch.setenv(ENV, json.dumps([old]))
    assert service._approved(*key, CODE) is not None
    registry = [old, new]
    for field, value in zip(("owner_user_id", "store_id", "marketplace"),
                            ("other", "foreign", "yandex")):
        registry.append({**old, field: value, "code_sha256": hashlib.sha256(field.encode()).hexdigest()})
    monkeypatch.setenv(ENV, json.dumps(registry))
    assert service._approved(*key, CODE) is None
    assert service._approved(*key, new_code).model_dump() == new
    for clock.now in (1060, 1061):
        assert service._approved(*key, new_code) is None
        assert service._approved(*key, CODE) is None


def test_ambiguous_registry_fails_closed(monkeypatch):
    from services.store_binding585 import _approved

    row = dict(owner_user_id="seller", store_id="shop", marketplace="ozon",
               external_account_id="cabinet", external_store_id="7100",
               expires_at=int(time.time()) + 600, code_sha256=hashlib.sha256(CODE.encode()).hexdigest())
    other = dict(row, store_id="other", code_sha256="a" * 64)
    for raw in (json.dumps([row, dict(row, store_id="other")]),
                json.dumps([row, other, dict(other, expires_at=1)]),
                json.dumps([row, dict(row, expires_at="invalid")]),
                '[{"store_id":"foreign",' + json.dumps(row)[1:] + ']'):
        monkeypatch.setenv(ENV, raw)
        assert _approved("seller", "shop", "ozon", CODE) is None


@pytest.fixture
def pilot(monkeypatch):
    monkeypatch.delenv(ENV, raising=False)
    engine = create_engine("sqlite://", poolclass=StaticPool,
                           connect_args={"check_same_thread": False})
    for model in (Workspace, Account, Store):
        model.__table__.create(engine)
    with Session(engine) as session:
        for owner, key in [("seller", "shop"), ("other", "foreign")]:
            session.add(Workspace(id="w" + key, owner_user_id=owner))
            session.add(Account(id="a" + key, workspace_id="w" + key, marketplace="ozon",
                                identity_status="unverified"))
            session.add(Store(id=key, marketplace_account_id="a" + key, marketplace="ozon",
                              label="Demo", store_key="primary", status="active"))
        session.commit()
        db = SimpleNamespace(execute=AsyncMock(side_effect=session.execute),
                             commit=AsyncMock(side_effect=session.commit),
                             rollback=AsyncMock(side_effect=session.rollback),
                             get_bind=session.get_bind)
        app = FastAPI()
        app.include_router(router.router, prefix="/api")
        app.dependency_overrides[router.get_db] = lambda: db
        app.dependency_overrides[router.get_current_user] = lambda: SimpleNamespace(id="seller")
        record = dict(owner_user_id="seller", store_id="shop", marketplace="ozon", external_account_id="synthetic-cabinet",
                      external_store_id="7100", expires_at=int(time.time()) + 600,
                      code_sha256=hashlib.sha256(CODE.encode()).hexdigest())
        with TestClient(app) as client:
            yield client, session, record
    engine.dispose()


@pytest.mark.parametrize("occupied", ["ashop", "aforeign"])
def test_existing_cabinet_cannot_be_taken_or_overwritten(pilot, monkeypatch, occupied):
    client, db, row = pilot
    account = db.get(Account, occupied)
    account.external_account_id = "existing" if occupied == "ashop" else row["external_account_id"]
    account.identity_status = "verified"
    db.commit()
    monkeypatch.setenv(ENV, json.dumps([row]))
    assert client.post(URL, json={"code": CODE}).status_code == 409
    assert db.get(Store, "shop").external_store_id is None
    assert db.get(Account, "ashop").external_account_id == ("existing" if occupied == "ashop" else None)


def test_one_time(pilot, monkeypatch):
    client, db, row = pilot
    monkeypatch.setenv(ENV, json.dumps([row]))
    assert client.post(URL, json={"code": "z" * 40}).status_code == 403
    assert client.post(URL, json={"code": CODE}).json() == {"bound": True}
    assert db.get(Store, "shop").external_store_id == "7100"
    assert db.get(Account, "ashop").identity_status == "verified"
    assert db.get(Account, "ashop").external_account_id == "synthetic-cabinet"
    assert client.post(URL, json={"code": CODE}).status_code == 409
    monkeypatch.setenv(ENV, json.dumps([{**row, "external_store_id": "8888"}]))
    assert client.post(URL, json={"code": CODE}).status_code == 409
    assert db.get(Store, "shop").external_store_id == "7100"


@pytest.mark.parametrize("change", [
    {"owner_user_id": "other"}, {"store_id": "foreign"}, {"marketplace": "yandex"},
    {"expires_at": 1}, {"external_store_id": "07100"}, {"external_store_id": 7100},
])
def test_mismatch(pilot, monkeypatch, change):
    client, db, row = pilot
    monkeypatch.setenv(ENV, json.dumps([{**row, **change}]))
    assert client.post(URL, json={"code": CODE}).status_code == 403
    assert db.get(Store, "shop").external_store_id is None


def test_no_trust_in_client(pilot, monkeypatch):
    client, db, row = pilot
    incomplete = {k:v for k,v in row.items() if k != 'external_account_id'}
    monkeypatch.setenv(ENV, json.dumps([incomplete]))
    assert client.post(URL, json={"code": CODE}).status_code == 403
    assert db.get(Account, "ashop").identity_status == "unverified"
    assert db.get(Account, "ashop").external_account_id is None
    monkeypatch.delenv(ENV)
    assert client.post(URL, json={"code": CODE}).status_code == 403
    for raw in ("bad", json.dumps([row, row])):
        monkeypatch.setenv(ENV, raw)
        assert client.post(URL, json={"code": CODE}).status_code == 403
    monkeypatch.setenv(ENV, json.dumps([row]))
    for body in ({"code": CODE, "external_store_id": "7100"}, {"code": 7100}, {"code": "short"}):
        reply = client.post(URL, json=body)
        assert reply.status_code == 422 and CODE not in reply.text
    assert client.post(URL, files={"file": ("file.xlsx", b"synthetic")}).status_code == 422
    assert client.post(URL.replace("/shop/", "/foreign/"), json={"code": CODE}).status_code == 404
    db.execute(update(Store).where(Store.id == "shop").values(status="archived"))
    db.commit()
    assert client.post(URL, json={"code": CODE}).status_code == 404
    assert not db.scalar(select(Store.id).where(Store.external_store_id.is_not(None)))


def test_conflicting_store_rolls_back(pilot, monkeypatch):
    client, db, row = pilot
    db.execute(update(Store).where(Store.id == "foreign").values(external_store_id="7100"))
    db.commit()
    monkeypatch.setenv(ENV, json.dumps([row]))
    assert client.post(URL, json={"code": CODE}).status_code == 409
    assert db.get(Store, "shop").external_store_id is None


def test_expiry_during_store_update_rolls_back_both(pilot, monkeypatch):
    from sqlalchemy import event
    from services import store_binding585 as service

    client, db, row = pilot
    monkeypatch.setenv(ENV, json.dumps([row]))
    clock = SimpleNamespace(now=row["expires_at"] - 1)
    monkeypatch.setattr(service, "time", SimpleNamespace(time=lambda: clock.now))

    @event.listens_for(db.get_bind(), "after_cursor_execute")
    def expire(conn, cursor, statement, params, context, many):
        if context.isupdate and context.compiled.statement.table.name == Store.__tablename__:
            clock.now = row["expires_at"]

    assert client.post(URL, json={"code": CODE}).status_code == 403
    assert clock.now == row["expires_at"]
    assert db.get(Store, "shop").external_store_id is None
    assert db.get(Account, "ashop").identity_status == "unverified"
    assert db.get(Account, "ashop").external_account_id is None


def test_locked_cabinet_overrides_stale_session(pilot, monkeypatch):
    client, db, row = pilot
    monkeypatch.setenv(ENV, json.dumps([row]))
    account = db.get(Account, "ashop")
    account.identity_status = "verified"
    account.external_account_id = row["external_account_id"]
    db.commit()
    db.refresh(account)
    db.execute(update(Account).where(Account.id == account.id)
               .values(external_account_id="another-cabinet")
               .execution_options(synchronize_session=False))
    assert account.external_account_id == row["external_account_id"]
    assert client.post(URL, json={"code": CODE}).status_code == 409
    assert db.get(Store, "shop").external_store_id is None

"""Resolve financial access using the existing authenticated seller and owned stores."""
from fastapi import Request
from sqlalchemy import select
from dependencies import get_current_user
from models.marketplace_account import MarketplaceAccount as Account
from models.marketplace_store import MarketplaceStore as Store
from models.workspace import Workspace


async def owned_history_stores570(db, user_id):
    """Keep the original XLSX store ID separate from the history identity."""
    rows = await db.execute(
        select(Store.id, Store.marketplace, Store.external_store_id,
               Store.store_key, Account.external_account_id, Store.label)
        .join(Account, Store.marketplace_account_id == Account.id)
        .join(Workspace, Account.workspace_id == Workspace.id)
        .where(Workspace.owner_user_id == user_id,
               Store.status == "active",
               Account.marketplace == Store.marketplace,
               Account.identity_status == "verified")
    )
    shops = []
    for store, market, external, store_key, cabinet, label in rows:
        # History scope only: never manufacture a store ID or use a cabinet
        # as a Yandex campaign. Preserve existing non-NULL history bindings.
        identity = external
        if external is None and market in ("wildberries", "ozon") and store_key == "primary":
            identity = cabinet
        if store and market and identity and identity.strip() == identity and "\x00" not in identity:
            shops.append((store, label, market, external, identity))
    return shops


async def owned_shops570(db, user_id):
    return [(store, market, identity) for store, _, market, _, identity
            in await owned_history_stores570(db, user_id)]


async def principal(cookie_header, session_factory):
    request = Request({"type": "http", "headers": [(b"cookie", cookie_header.encode("latin1"))]})
    async with session_factory() as db:
        user = await get_current_user(request, db)
        return str(user.id), await owned_shops570(db, user.id)


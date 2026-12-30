"""Resolve financial access using the existing authenticated seller and owned stores."""
from fastapi import Request
from sqlalchemy import select
from dependencies import get_current_user
from models.marketplace_account import MarketplaceAccount as Account
from models.marketplace_store import MarketplaceStore as Store
from models.workspace import Workspace


async def principal(cookie_header, session_factory):
    request = Request({"type": "http", "headers": [(b"cookie", cookie_header.encode("latin1"))]})
    async with session_factory() as db:
        user = await get_current_user(request, db)
        rows = await db.execute(
            select(Store.id, Store.marketplace, Store.external_store_id)
            .join(Account, Store.marketplace_account_id == Account.id)
            .join(Workspace, Account.workspace_id == Workspace.id)
            .where(Workspace.owner_user_id == user.id,
                   Store.status == "active",
                   Account.marketplace == Store.marketplace,
                   Account.identity_status == "verified")
        )
        return str(user.id), [tuple(row) for row in rows if all(row)]


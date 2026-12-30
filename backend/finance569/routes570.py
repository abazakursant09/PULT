"""Authenticated same-origin history. Mount under /api; initialize schema separately."""
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from csrf import _normalize
from database import get_db
from dependencies import get_current_user
from models.marketplace_account import MarketplaceAccount as Account
from models.marketplace_store import MarketplaceStore as Store
from models.workspace import Workspace
from .pg570 import put570, restore570, revisions570, snapshot570, versions570


router = APIRouter(prefix="/finance-history")


class Key570(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    key: str


class Write570(Key570):
    value: str
    expected: int = Field(ge=0, le=2**63 - 1)


class Restore570(Key570):
    revision: int = Field(gt=0, le=2**63 - 1)
    expected: int = Field(ge=0, le=2**63 - 1)


async def _access(request: Request, response: Response,
                  user=Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    if request.method == "POST":
        headers = request.headers
        sources = headers.getlist("origin") or headers.getlist("referer")
        target = _normalize(str(request.base_url))
        if (not target or len(sources) != 1 or _normalize(sources[0]) != target
                or headers.get("sec-fetch-site", "same-origin") != "same-origin"):
            raise HTTPException(403, "Источник запроса не подтверждён.")
        if headers.get("content-type", "").partition(";")[0].strip().lower() != "application/json":
            raise HTTPException(415, "Ожидается JSON.")

    rows = await db.execute(
        select(Store.id, Store.marketplace, Store.external_store_id)
        .join(Account, Store.marketplace_account_id == Account.id)
        .join(Workspace, Account.workspace_id == Workspace.id)
        .where(Workspace.owner_user_id == user.id,
               Store.status == "active",
               Account.marketplace == Store.marketplace,
               Account.identity_status == "verified")
    )
    return db, str(user.id), [tuple(row) for row in rows if all(row)]


async def _call(access, operation, *args, write=False):
    db, uid, shops = access
    try:
        result = await operation(db, uid, shops, *args)
    except ValueError:
        await db.rollback()
        raise HTTPException(403, "Нет доступа к записи истории.") from None
    except RuntimeError:
        await db.rollback()
        raise HTTPException(409, "История изменилась. Обновите данные и повторите.") from None
    if write:
        await db.commit()
        return {"revision": result}
    return result


@router.get("")
async def snapshot(access=Depends(_access)):
    return await _call(access, snapshot570)


@router.get("/revisions")
async def revisions(access=Depends(_access)) -> dict[str, int]:
    return await _call(access, revisions570)


@router.post("")
async def save(body: Write570, access=Depends(_access)):
    return await _call(access, put570, body.key, body.value, body.expected, write=True)


@router.post("/versions")
async def versions(body: Key570, access=Depends(_access)):
    return await _call(access, versions570, body.key)


@router.post("/restore")
async def restore(body: Restore570, access=Depends(_access)):
    return await _call(access, restore570, body.key, body.revision, body.expected, write=True)

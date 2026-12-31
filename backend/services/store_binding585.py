"""Redeem an operator-approved store binding; never verify a cabinet or API key.

STORE_BINDINGS_585_JSON is a server-only JSON array of Grant records. Issue
independent secrets.token_urlsafe(32) codes out of band; store only their
lowercase SHA-256 digests and an absolute Unix expiry. No client file lookup.
The store's immutable NULL -> ID transition is the durable redemption marker.
"""
import hashlib
import hmac
import json
import os
import time
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter
from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from models.marketplace_account import MarketplaceAccount as Account
from models.marketplace_store import MarketplaceStore as Store
from models.workspace import Workspace


class Grant(BaseModel):
    # Independent operator attestation of the marketplace-issued cabinet ID.
    # Never derive this from the store ID, seller input, or the workbook.
    external_account_id: str = Field(min_length=1, max_length=128, pattern=r"^[^\s\x00-\x1f\x7f]+$")
    model_config = ConfigDict(extra="forbid", strict=True)
    owner_user_id: str = Field(min_length=1, max_length=36)
    store_id: str = Field(min_length=1, max_length=36)
    marketplace: Literal["wildberries", "ozon", "yandex"]
    external_store_id: str = Field(pattern=r"^[1-9][0-9]{0,31}$")
    code_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    expires_at: int = Field(gt=0)


_grants = TypeAdapter(list[Grant])


def _unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("duplicate field")
    return obj


def _approved(owner, store, market, code):
    """Registry order is issuance order (oldest first), never expiry order.

    Append replacements. Only the last row per owner/store/market is eligible,
    even if expired. Never prune it while retaining an older row for that key.
    Reusing a digest anywhere makes the entire registry ambiguous.
    """
    try:
        rows = _grants.validate_python(json.loads(
            os.environ.get("STORE_BINDINGS_585_JSON", "[]"), object_pairs_hook=_unique_fields))
    except (ValueError, RecursionError):
        return None
    seen = set()
    latest = None
    for row in rows:
        if row.code_sha256 in seen:
            return None
        seen.add(row.code_sha256)
        if (row.owner_user_id, row.store_id, row.marketplace) == (owner, store, market):
            latest = row
    if latest is None or latest.expires_at <= time.time():
        return None
    digest = hashlib.sha256(code.encode()).hexdigest()
    return latest if hmac.compare_digest(latest.code_sha256, digest) else None


class BindingDenied(Exception):
    pass


class BindingConflict(Exception):
    pass


async def confirm_binding(db: AsyncSession, owner: str, store_id: str, code: str) -> None:
    """Caller commits or rolls back. Lock ownership together with the target."""
    if db.get_bind().dialect.name == "postgresql":
        # Uniqueness spans cabinets, including claims with no existing row.
        # Serialize writers before taking any row locks, never upgrade after
        # UPDATE. Ordinary readers remain concurrent until commit/rollback.
        await db.execute(text("LOCK TABLE marketplace_stores IN SHARE ROW EXCLUSIVE MODE"))
        # A transaction-wide snapshot (e.g. taken by authentication) could
        # otherwise miss the preceding writer even after the lock is granted.
        isolation = (await db.execute(text("SHOW transaction_isolation"))).scalar_one()
        if isolation != "read committed":
            raise BindingConflict
    row = (await db.execute(
        # Read cabinet identity from the locked row, not a cached ORM instance.
        select(Store.marketplace, Store.external_store_id, Store.marketplace_account_id, Store.store_key,
               Account.identity_status, Account.external_account_id)
        .join(Account, Account.id == Store.marketplace_account_id)
        .join(Workspace, Workspace.id == Account.workspace_id)
        .where(Workspace.owner_user_id == owner, Store.id == store_id,
               Account.marketplace == Store.marketplace, Store.status == "active")
        # PostgreSQL FOR NO KEY UPDATE: still excludes ownership/status
        # changes, but allows the FK KEY SHARE from a concurrent cabinet insert.
        .with_for_update(key_share=True)
    )).one_or_none()
    if row is None:
        raise LookupError
    market, current, account_id, store_key, identity_status, external_account_id = row
    if current is not None:
        raise BindingConflict
    grant = _approved(owner, store_id, market, code)
    if grant is None:
        raise BindingDenied
    if identity_status == 'verified':
        if external_account_id != grant.external_account_id:
            raise BindingConflict
        # finance569.principal uses the verified cabinet as the legacy history
        # identity of a primary WB/Ozon store without a store ID. Never change
        # this scope implicitly. Both IDs are independently operator-attested.
        if (market in ('wildberries', 'ozon') and store_key == 'primary'
                and grant.external_store_id != external_account_id):
            raise BindingConflict
    elif identity_status == 'unverified' and external_account_id is None:
        # Never unlock previous bindings through verification of a new shop.
        sibling = await db.execute(select(Store.id).where(
            Store.marketplace_account_id == account_id,
            Store.external_store_id.is_not(None)).limit(1))
        if sibling.first() is not None:
            raise BindingConflict
        claimed = await db.execute(update(Account).where(
            Account.id == account_id, Account.identity_status == 'unverified',
            Account.external_account_id.is_(None)
        ).values(external_account_id=grant.external_account_id, identity_status='verified'))
        if claimed.rowcount != 1:
            raise BindingConflict
    else:
        raise BindingConflict

    if grant.expires_at <= time.time():
        raise BindingDenied
    result = await db.execute(
        update(Store).where(Store.id == store_id, Store.marketplace == market,
                            Store.marketplace_account_id == account_id,
                            Store.status == "active", Store.external_store_id.is_(None))
        .values(external_store_id=grant.external_store_id)
    )
    if result.rowcount != 1:
        raise BindingConflict
    duplicate = await db.execute(
        select(Store.id).where(Store.id != store_id, Store.marketplace == market,
                               Store.external_store_id == grant.external_store_id).limit(1)
    )
    if duplicate.first() is not None:
        raise BindingConflict
    # The write itself can wait on locks. Reject before returning for commit;
    # the caller rolls back both the cabinet claim and the store binding.
    if grant.expires_at <= time.time():
        raise BindingDenied

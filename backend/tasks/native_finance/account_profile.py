"""Opt-in account data, separate from XLSX and report provenance."""
import json
import sqlite3
from pathlib import Path
from contextlib import closing
from hashlib import sha256
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field

Money = Annotated[str, Field(strict=True, pattern=r"^\d{1,12}([,.]\d{1,2})?$")]
Count = Annotated[str, Field(strict=True, pattern=r"^[1-9]\d{0,5}$")]
Key = Annotated[str, Field(max_length=400, min_length=1)]
Period = Annotated[str, Field(pattern=r"^\d{4}-\d\d-\d\d/\d{4}-\d\d-\d\d$")]

class Price(BaseModel):
    model_config = ConfigDict(extra='forbid')
    id: Key
    period: Period
    price: Money

class GroupUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    version: int = Field(ge=0,strict=True)
    names: dict[Key,Annotated[str,Field(max_length=70)]] = Field(max_length=5000)

def save_groups(path,identity,data):
    if not Path(path).is_absolute() or not all(identity):
        raise ValueError
    key=sha256(json.dumps(identity,sort_keys=True).encode()).hexdigest()
    with closing(sqlite3.connect(path,timeout=2)) as db,db:
        db.execute("CREATE TABLE IF NOT EXISTS product_groups(channel TEXT PRIMARY KEY, version INTEGER, names TEXT)")
        db.execute("BEGIN IMMEDIATE")
        row=db.execute("SELECT version,names FROM product_groups WHERE channel=?",(key,)).fetchone()
        if data.version!=(row[0] if row else 0):
            raise ValueError
        names=json.loads(row[1]) if row else {}
        for sku,name in data.names.items():
            if name.strip():
                names[sku]=name.strip()
            else:
                names.pop(sku,None)
        if len(names)>5000:
            raise ValueError
        db.execute("INSERT OR REPLACE INTO product_groups VALUES(?,?,?)",(key,data.version+1,json.dumps(names)))
        return dict(version=data.version+1,names=names)

class Update(BaseModel):
    model_config = ConfigDict(extra='forbid')
    revision: str | None = Field(default=None, pattern=r'^[a-f0-9]{64}$', exclude=True)
    version: int = Field(ge=0, strict=True)
    terms: dict[Key, tuple[Money,Count,Count,Count,Money]] = Field(max_length=500)
    expenses: dict[Period,tuple[Money | None,Money | None]] = Field(max_length=120)
    prices: list[Price] = Field(max_length=5000)

def profile(path, identity, data=None):
    if not Path(path).is_absolute() or not all(identity):
        raise ValueError
    key=sha256(json.dumps(identity,sort_keys=True).encode()).hexdigest()
    with closing(sqlite3.connect(path,timeout=2)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS seller_profile(channel TEXT PRIMARY KEY, payload TEXT NOT NULL)")
        if data is not None:
            db.execute("BEGIN IMMEDIATE")
        row=db.execute("SELECT payload FROM seller_profile WHERE channel=?",(key,)).fetchone()
        current=Update.model_validate_json(row[0]) if row else Update(version=0,terms={},expenses={},prices=[])
        if data is None:
            return current
        if data.version!=current.version:
            raise ValueError
        saved=data.model_copy(update={'version':current.version+1})
        db.execute("INSERT OR REPLACE INTO seller_profile VALUES (?,?)",(key,saved.model_dump_json()))
        if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='last_checks'").fetchone():
            check=db.execute("SELECT payload FROM last_checks WHERE channel=?",(key,)).fetchone()
            if check and data.revision:
                if data.revision != json.loads(check[0])['revision']:
                    raise ValueError('Сверьте актуальную загрузку.')
                db.execute("CREATE TABLE IF NOT EXISTS profile_snapshot(channel TEXT PRIMARY KEY,revision TEXT,version INTEGER)")
                db.execute("INSERT OR REPLACE INTO profile_snapshot VALUES (?,?,?)",
                           (key,json.loads(check[0])['revision'],saved.version))
        return saved

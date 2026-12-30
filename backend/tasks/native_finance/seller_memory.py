"""Only persist explicit edits, scoped to the admitted report and seller."""
import json
import sqlite3
from decimal import Decimal
from contextlib import closing
from hashlib import sha256
from pathlib import Path
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field
from .account_profile import Key, Money, Count

class Entry(BaseModel):
    model_config = ConfigDict(extra='forbid')
    sku: Key
    price: Money
    unit: Literal['шт','пара','комплект','упаковка']
    pack: Count
    qty: Count | None = None

def historical_returns(rows,prices):
    """Linked financial returns only. This is not a stock movement."""
    seen={}
    results=[]
    for r in rows:
        key=r.get('key')
        if key and key in seen:
            if seen[key]!=r:
                return ['Возвраты расходятся. Проверьте исправленную детализацию.']
            continue
        seen[key]=r
        day=r.get('saleOn')
        qty=r.get('returnedUnits')
        sku=r.get('sku')
        if not (key and day and sku and r.get('saleKey') and isinstance(qty,int) and qty>0):
            results.append(f'{sku}: для возврата нужна связь с исходной продажей.')
            continue
        applicable=[p for p in reversed(prices) if p['sku']==sku and p['period'][:10]<=day]
        if not applicable:
            results.append(f'{sku}: нет цены на дату продажи {day}.')
            continue
        p=max(applicable,key=lambda x:x['period'][:10])
        amount=Decimal(p['price'].replace(',','.'))*int(p['pack'])*qty
        value=f'{amount:.2f}'.replace('.',',')
        results.append(f'{sku} · возврат {qty} · продажа {day} · себестоимость {value} ₽. Проверьте пригодность; к прибыли не прибавляем.')
    return results

class MemoryChange(BaseModel):
    model_config = ConfigDict(extra='forbid')
    revision: Key
    version: int = Field(strict=True,ge=0)
    prices: list[Entry] = Field(default_factory=list,max_length=100)
    decision: Key | None = None
    expenses: tuple[Money,Money] | None = None
    complete: bool = Field(default=False,strict=True)

def read_memory(db,channel):
    if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='seller_memory'").fetchone():
        row=db.execute("SELECT payload FROM seller_memory WHERE channel=?",(channel,)).fetchone()
        if row:
            return json.loads(row[0])
    return dict(version=0,prices=[],journal=[])

def update(state,report,change):
    if not report or change.version!=state['version'] or change.revision!=report['revision']:
        raise ValueError
    items={r['sku']:r for r in (report.get('itemAudit') or {}).get('items',[])}
    if change.expenses is not None:
        owner=(report.get('itemAudit') or {}).get('owner')
        if not owner or not items:
            raise ValueError
        state.setdefault('expenses',{})[owner['period']]=dict(
            values=list(change.expenses),revision=change.revision,complete=change.complete)
    if len(set(p.sku for p in change.prices))!=len(change.prices):
        raise ValueError
    for p in change.prices:
        row=items.get(p.sku)
        if not row or int(p.pack)>99999 or (row['qty'] is not None and p.qty is not None):
            raise ValueError
        record=dict(**p.model_dump(),period=row['period'],revision=change.revision)
        last=next((x for x in reversed(state['prices']) if x['sku']==p.sku),None)
        if record!=last:
            state['prices'].append(record)
    if change.decision:
        line=next((l for l in report['lines'] if l['key']==change.decision),None)
        if not line or not line['points'] or line['after']<=line['before']:
            raise ValueError
        period=report['periods'][1]
        if not any(d['key']==change.decision and d['period']==period for d in state['journal']):
            state['journal'].insert(0,dict(key=line['key'],title=line['title'],period=period,
                basis=json.dumps(line['basis'],ensure_ascii=False,separators=(',',':')),amount=line['after'],
                action='Сверить тариф и маршрут' if line['key']=='delivery' else 'Сверить расход с выкупами'))
    if len(state['prices'])>10000 or len(state['journal'])>1000:
        raise ValueError
    state['version']+=1
    return state

def save_memory(path,identity,change):
    from .owner_pulse import digest
    if not Path(path).is_absolute() or not all(identity):
        raise ValueError
    channel=sha256(json.dumps(identity,sort_keys=True).encode()).hexdigest()
    with closing(sqlite3.connect(path,timeout=2)) as db,db:
        db.execute("CREATE TABLE IF NOT EXISTS seller_memory(channel TEXT PRIMARY KEY,payload TEXT NOT NULL)")
        db.execute("BEGIN IMMEDIATE")
        state=update(read_memory(db,channel),digest(db,channel),change)
        db.execute("INSERT OR REPLACE INTO seller_memory VALUES(?,?)",(channel,json.dumps(state)))
        return state


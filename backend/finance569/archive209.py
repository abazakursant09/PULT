"""Offline synthetic snapshots. The harness supplies the trusted account and DB path."""
import json
import re
import sqlite3
from contextlib import closing
from datetime import date
from pathlib import Path


def _require(condition):
    if not condition:
        raise ValueError('Invalid snapshot or conflicting store scope')


def _object(pairs):
    result = dict(pairs)
    _require(len(result) == len(pairs))
    return result


def _json(text):
    _require(isinstance(text, str) and len(text) <= 4_000_000)
    try:
        return json.loads(text, object_pairs_hook=_object)
    except (ValueError, RecursionError):
        raise ValueError('Invalid archive JSON') from None


def _text(value):
    return (isinstance(value, str) and 0 < len(value) <= 2048 and value.strip() == value
            and not re.search(r'[\x00-\x1f]|bearer\s|password|authorization|api[_-]?key|access[_-]?token|private key|eyJ[\w-]+\.', value, re.I))


def _period(value):
    _require(_text(value) and re.fullmatch(r'\d{4}-\d\d-\d\d/\d{4}-\d\d-\d\d', value))
    _require(date.fromisoformat(value[:10]) <= date.fromisoformat(value[-10:]))


def _int(n):
    return type(n) is int and abs(n) < 2**53


def _money(s):
    return isinstance(s, str) and re.fullmatch(r'-?[0-9]{1,48}', s)


def _rubles(s):
    if not isinstance(s, str):
        return False
    spaces = ' \u00a0\u202f'
    match = re.fullmatch(r'(0|[1-9][0-9]{0,8}|[1-9][0-9]{0,2}(?:[ \u00a0\u202f][0-9]{3}){1,2})(?:[.,]([0-9]{1,2}))?', s.strip(spaces))
    if not match:
        return False
    whole = int(''.join(match[1].split()))
    return whole * 100 + int((match[2] or '').ljust(2, '0')) <= 10_000_000_000


def _product(barcode, pack):
    _require((barcode is None or _text(barcode)) and (pack is None or _int(pack) and pack > 0))


def _forecast(r, store, period, scope, market):
    required = set('store sku target pack barcode low base high qty days start stock cost unit'.split())
    _require(required <= r.keys() <= required | {'raw','cap','history','basis','scope','revision'})
    if 'scope' in r or 'revision' in r:
        _require(_json(r.get('scope')) == [scope,market,store,r['sku']])
        revision = _json(r.get('revision'))
        _require(isinstance(revision,list) and len(revision)==17 and revision[0]==r['sku'])
        _period(revision[1])
        _require(revision[1][-10:]==r['start'] and revision[2:4]==[r['pack'],r['barcode']])
        _product(revision[3],revision[2])
        _require(all(x is None or _int(x) for x in revision[4:]))
    _require(r['store'] == store and r['target'] == period)
    _product(r['barcode'], r['pack'])
    _require(all(_money(r[k]) for k in ('low','base','high','unit')) and _money(r.get('raw','0')))
    _require(_int(r['qty']) and r['qty'] >= 0 and _int(r['days']) and r['days'] > 0)
    _require(all(r.get(k) is None or _int(r[k]) and r[k] >= 0 for k in ('stock','cost','cap')))
    _require(_text(r['start']) and date.fromisoformat(r['start']).isoformat() == r['start'])
    history = r.get('history', [])
    _require(isinstance(history, list))
    for p in history:
        _require(isinstance(p, dict) and set(p) == {'month','qty','profit','error'})
        _period(p['month'])
        _require(_int(p['qty']) and p['qty'] >= 0 and _int(p['profit']) and _money(p['error']))
    if 'basis' in r:
        b = r['basis']
        fields = {'sales','commission','logistics','refunds'}
        core = {'sku','pack','barcode','qty','base'}
        _require(isinstance(b, dict) and set(b)-core in (fields, fields | {'cogs','ads','extra'}) and core <= b.keys())
        _require(all(type(b[k]) is type(r[k]) and b[k] == r[k] for k in ('sku','pack','barcode','qty')))
        _require(_money(b['base']) and b['base'] == r.get('raw', b['base']))
        _require(all(b[k] is None or _money(b[k]) for k in set(b)-core))


def _key_parts(key):
    _require(isinstance(key, str))
    prefix, _, suffix = key.partition(':')
    _require(prefix in ('cost82','choice148','forecast87','owner239'))
    parts = _json(suffix)
    _require(isinstance(parts, list) and len(parts) == (3 if prefix == 'cost82' else 4)
             and all(map(_text, parts)))
    scope, market, store = parts[:3]
    _require(re.fullmatch('[0-9a-f]{64}', scope))
    if prefix != 'cost82':
        _period(parts[3])
    return prefix, parts


def canonical_key(key):
    """Match JSON.stringify on the validated string array, without Unicode folding."""
    prefix, parts = _key_parts(key)
    result = prefix + ':' + json.dumps(parts, ensure_ascii=False, separators=(',', ':'))
    result.encode('utf-8')  # reject unpaired surrogates before database access
    return result


def _unique_keys(values):
    # Preserve the archive's original spelling for round trips, never collapse aliases.
    _require(len({canonical_key(key) for key in values}) == len(values))


def _validate(key, value):
    prefix, parts = _key_parts(key)
    scope, market, store = parts[:3]
    data = _json(value)
    if prefix == 'owner239':
        _require(isinstance(data, list) and len(data) in (3,4) and all(map(_rubles, data[:3])))
        if len(data)==4:
            proof=_json(data[3])
            _require(isinstance(proof,list) and len(proof)==7 and
                     proof[:5]==['expenses469:v1',scope,market,store,parts[3]])
            _require(type(proof[5]) is bool and isinstance(proof[6],list))
            for encoded in proof[6]:
                row=_json(encoded)
                _require(isinstance(row,list) and len(row)==15 and _text(row[0]))
                _product(row[1],row[2])
                _require(type(row[12]) is bool and all(x is None or _int(x) for x in row[3:12]+row[13:]))
    elif prefix == 'cost82':
        _require(isinstance(data, dict))
        for identity, pair in data.items():
            item = _json(identity)
            _require(isinstance(item, list) and len(item) == 4 and _text(item[0]))
            _period(item[1])
            _product(*item[2:])
            _require(isinstance(pair,list) and len(pair)==2 and all(map(_int,pair))
                     and pair[0]>0 and pair[1]>=0)
    else:
        period = parts[3]
        _require(isinstance(data,list))
        seen = set()
        for row in data:
            _require(isinstance(row,dict) and _text(row.get('sku')) and row['sku'] not in seen)
            seen.add(row['sku'])
            if prefix == 'forecast87':
                _forecast(row, store, period, scope, market)
                continue
            _require(set(row) == {'sku','basis','action','title','period'} and row['period']==period
                     and _text(row['title']) and _text(row['action']))
            fp = _json(row['basis'])
            _require(isinstance(fp,list) and len(fp)==14 and fp[:2]==[row['sku'],period])
            _product(fp[3],fp[2])
            _require(all(n is None or _int(n) for n in fp[4:]))
    return scope, market, store


def _account(account):
    _require(_text(account) and len(account)<=256)


def save209(path: Path, account: str, values: dict[str, str]) -> int:
    _account(account)
    _require(isinstance(values,dict))
    values = values.copy()
    _unique_keys(values)
    bindings = {_validate(k,v) for k,v in values.items()}
    payload = json.dumps(values,sort_keys=True,separators=(',',':'))
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS scopes209(scope TEXT PRIMARY KEY, account TEXT, market TEXT, store TEXT)')
        db.execute('CREATE TABLE IF NOT EXISTS snapshots209(account TEXT, rev INTEGER, payload TEXT, PRIMARY KEY(account,rev))')
        for scope, market, store in bindings:
            db.execute('INSERT OR IGNORE INTO scopes209 VALUES(?,?,?,?)',(scope,account,market,store))
            _require(db.execute('SELECT account,market,store FROM scopes209 WHERE scope=?',
                                (scope,)).fetchone()==(account,market,store))
        last = db.execute('SELECT rev,payload FROM snapshots209 WHERE account=? ORDER BY rev DESC LIMIT 1',
                          (account,)).fetchone()
        if last and last[1] == payload:
            return last[0]
        rev = last[0]+1 if last else 1
        db.execute('INSERT INTO snapshots209 VALUES(?,?,?)',(account,rev,payload))
        return rev


def restore209(path: Path, account: str) -> dict[str, str]:
    _account(account)
    if not path.exists():
        return {}
    with closing(sqlite3.connect(path)) as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='snapshots209'").fetchone():
            return {}
        last = db.execute('SELECT payload FROM snapshots209 WHERE account=? ORDER BY rev DESC LIMIT 1',
                          (account,)).fetchone()
        if not last:
            return {}
        data = json.loads(last[0],object_pairs_hook=_object)
        _require(isinstance(data,dict))
        _unique_keys(data)
        for k,v in data.items():
            scope,market,store = _validate(k,v)
            _require(db.execute('SELECT account,market,store FROM scopes209 WHERE scope=?',
                                (scope,)).fetchone()==(account,market,store))
        return data

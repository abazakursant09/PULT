"""Learn only from selected interventions in the admitted local register."""
import json
from collections import defaultdict
from .freeze213 import freeze, plans
from .match213 import match
from .compare213 import compare
from .drivers213 import drivers
from .rating213 import rating
from .calibrate213 import calibrate

KEY = ('market', 'store', 'sku', 'batch')


def ingest(db, channel, events):
    for event in events:
        plan = event.get('selected213')
        rows = event.get('evidence213', [])
        if plan is None and not rows:
            continue
        if not isinstance(rows, list):
            raise ValueError('invalid evidence')
        for row in ([plan] if plan is not None else []) + rows:
            if not isinstance(row, dict) or any(row.get(k) != event.get(k) for k in KEY):
                raise ValueError('intervention scope mismatch')
        if plan is not None and not freeze(db, channel, plan):
            raise ValueError('invalid or changed selection')
        if plan is not None and 'qty' in plan and 'label' in plan:
            from .archive216 import save
            if not save(db,channel,plan):
                raise ValueError('conflicting registered plan')
        db.execute("""CREATE TABLE IF NOT EXISTS facts213(
            channel NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(channel,payload))""")
        for row in rows:
            if type(row.get('revision')) is not int or row['revision'] < 1:
                raise ValueError('invalid revision')
            db.execute('INSERT OR IGNORE INTO facts213 VALUES (?,?)',
                       (channel, json.dumps(row, sort_keys=True, allow_nan=False)))


def learn(db, channel, market, store, asof, risks):
    if db.execute("SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('facts213','freeze213')").fetchone()[0] != 2:
        return []
    facts = defaultdict(list)
    for payload, in db.execute('SELECT payload FROM facts213 WHERE channel=?', (channel,)):
        row = json.loads(payload)
        facts[tuple(row[k] for k in KEY)].append(row)
    groups = defaultdict(list)
    references = defaultdict(list)
    history = []
    for p in plans(db, channel):
        if (p['market'], p['store']) != (market, store) or p['start'] > asof:
            continue
        sku, action = p['sku'], p['decision']
        item = {k:p[k] for k in ('sku','decision','batch','start','deadline','end','forecast')}
        history.append(item)
        if p['end'] > asof:
            item.update(status='pending')
            continue
        matched = match(p, facts[tuple(p[k] for k in KEY)])
        if matched['status'] != 'ok':
            item.update(status='hold', reason=matched['reason'])
            continue
        actual = matched['actual']
        result = compare(p, actual)
        detail = drivers(p, actual, result['net'])
        if detail is None:
            item.update(status='hold')
            continue
        item.update(result, drivers=detail)
        for source in (actual['ref'], actual['baseline']['ref']):
            references[sku, source].append(item)
    # A single measured row cannot prove multiple independent batches.
    for linked in references.values():
        if len(linked) > 1:
            for item in linked:
                for field in ('net', 'variance', 'drivers'):
                    item.pop(field, None)
                item.update(status='hold', reason='shared_evidence')
    for item in history:
        sku = item['sku']
        if item['status'] == 'ok' and risks.get(sku, {}).get('batch') != item['batch']:
            groups[sku, item['decision']].append({k:item[k] for k in ('batch','forecast','net')})
    scores = {key:rating(rows) for key,rows in groups.items()}
    for item in history:
        item['rating'] = scores.get((item['sku'],item['decision']), rating([]))
    for sku, risk in risks.items():
        accepted = []
        for option in risk.get('choices', []):
            adjusted = calibrate(groups[sku, option['kind']], option['net'])
            if adjusted is not None:
                option.update(rawNet=option['net'], net=adjusted)
            if option['net'] > 0:
                accepted.append(option)
            else:
                risk.setdefault('excluded213', []).append(option)
        risk['choices'] = sorted(accepted, key=lambda o:-o['net'])
    return sorted(history, key=lambda h:h['end'], reverse=True)

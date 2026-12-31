"""Opt-in summary, monitored SKU, goals and outcomes. Never store raw books."""
from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json
import sqlite3
from .delivery_watch import capture, present, update
from . import owner_watch, owner_pulse


def history(filename, identity, view=None, files=(), change=None):
    rows, _ = _history_with_revision(filename, identity, view, files, change)
    return rows


def _history_with_revision(filename, identity, view, files, change=None):
    # A repeated upload can match an older row, not necessarily rows[0].
    revision = None
    if not filename or not Path(filename).is_absolute() or not all(identity):
        raise ValueError("history unavailable")
    def digest(obj):
        return sha256(json.dumps(obj, sort_keys=True).encode()).hexdigest()
    channel = digest(identity)
    with closing(sqlite3.connect(filename, timeout=2)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS summary_v1(
            id INTEGER PRIMARY KEY, channel TEXT NOT NULL, revision TEXT NOT NULL,
            saved TEXT DEFAULT CURRENT_TIMESTAMP, payload TEXT NOT NULL, UNIQUE(channel,revision))""")
        if view is not None:
            docs = view['documentReview']['documents']
            if (not files or len(files) != len(docs) or not any(d['status']=='accepted' for d in docs)
                    or any(d['status'] not in ('accepted','duplicate') for d in docs)
                    or any((view.get(k) or {}).get('conflict') for k in ('adReview','promoFunding','logisticsGrowth'))):
                raise ValueError("unverified")
            periods = sorted(view['intake']['periods'])
            extras={f for d,f in zip(docs,files) if d.get('form')=='Прайс поставщика'}
            revision = digest([periods,sorted({sha256(f).hexdigest() for f in files if f not in extras})])
            from .buy226 import remember
            remember(db,channel,revision,view.get('prices226'))
            growth = view.get('logisticsGrowth') or {}
            rows = growth.get('rows',[])
            line = growth.get('total') or (rows[0] if len(rows)==1 else None)
            item = dict(periods=periods,files=view['intake']['files'])
            if line and line.get('refs'):
                item['delivery'] = [line['before'],line['after']]
                item['basis'] = growth.get('period')
            if view.get('comparison'):
                pair = view['comparison']
                item['comparable'] = pair['dates']
                item['totals'] = [r[1:4] for r in pair['totals']]
            # Stock is a point-in-time supplement, never a financial window.
            # Keep it in the upload revision, out of per-period task signatures.
            financial = [(d, f) for d, f in zip(docs, files)
                         if d.get('form') not in ('Остатки по складам','Возвраты покупателей','Прайс поставщика')
                         and d.get('status')!='duplicate']
            finance_docs = [d for d, _ in financial]
            finance_files = [f for _, f in financial]
            capture(item,view,finance_docs,finance_files)
            owner_watch.capture(item,view,finance_docs,finance_files)
            inserted=db.execute("INSERT OR IGNORE INTO summary_v1(channel,revision,payload) VALUES(?,?,?)",
                       (channel,revision,json.dumps(item)))
            if inserted.rowcount:
                from .evidence252 import extract
                extra=extract(identity[2], [f for doc,f in zip(docs,files) if doc['status']=='accepted' and f not in extras],periods)
                owner_pulse.store(db,channel,revision,item,{**view,**{k:extra[k] for k in ('routes256','quality247') if extra.get(k)}},market=identity[2])
            elif view.get('insights'):
                owner_pulse.store_checks(db,channel,revision,item,view)
            db.execute("""DELETE FROM summary_v1 WHERE channel=? AND id NOT IN
                       (SELECT id FROM summary_v1 WHERE channel=? ORDER BY id DESC LIMIT 8)""",(channel,channel))
        def read():
            return [dict(revision=rev,saved=saved,**json.loads(raw)) for rev,saved,raw in db.execute(
                "SELECT revision,saved,payload FROM summary_v1 WHERE channel=? ORDER BY id DESC LIMIT 8",(channel,))]
        if change:
            db.execute('BEGIN IMMEDIATE')
            apply=owner_watch.update if isinstance(change,owner_watch.Goal) else update
            payload=apply(read(),change)
            db.execute('UPDATE summary_v1 SET payload=? WHERE channel=? AND revision=?',
                       (json.dumps(payload),channel,change.revision))
        rows=owner_watch.present(present(read()))
        if rows:
            pulse=owner_pulse.digest(db,channel,market=identity[2])
            if pulse:
                rows[0]['pulse']=pulse
        return rows, revision


async def history_fields(filename, identity, view=None, files=()):
    from starlette.concurrency import run_in_threadpool
    if not filename:
        return {}
    try:
        rows, revision = await run_in_threadpool(_history_with_revision, filename, identity, view, files)
        result = dict(history=rows)
        if revision is not None:
            result['historyRevision'] = revision
        return result
    except (OSError, sqlite3.Error, ValueError, KeyError, TypeError, IndexError):
        return dict(historyUnavailable=True)

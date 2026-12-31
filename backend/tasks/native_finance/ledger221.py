"""Minimal per-account snapshots; never replay a receipt from another upload."""
import json


def compare(db,channel,periods,rows):
    from .history221 import history
    period=json.dumps(sorted(periods))
    db.execute("""CREATE TABLE IF NOT EXISTS return_windows221(
        channel TEXT,period TEXT,payload TEXT,PRIMARY KEY(channel,period))""")
    previous=[]
    for (payload,) in db.execute(
            "SELECT payload FROM return_windows221 WHERE channel=? AND period<>? ORDER BY rowid DESC LIMIT 24",
            (channel,period)):
        previous.extend(json.loads(payload))
    fields=('address','id','order','sku','qty','amount','linked223','ref','label','auto220','salesCheck','cause')
    snapshot=[{k:r.get(k) for k in fields} for r in rows or []]
    db.execute("INSERT OR REPLACE INTO return_windows221 VALUES(?,?,?)",
               (channel,period,json.dumps(snapshot)))
    db.execute("""DELETE FROM return_windows221 WHERE channel=? AND rowid NOT IN
        (SELECT rowid FROM return_windows221 WHERE channel=? ORDER BY rowid DESC LIMIT 24)""",
               (channel,channel))
    return history(previous,rows) if rows and previous else rows


"""One authoritative period per shop. Keep only the quantities used for demand."""
import json
from datetime import date, timedelta
from .windows209 import windows
from .buffer209 import buffer
from .season209 import season


def remember(db,channel,revision,report):
    if not report or report.get('status')!='ok' or not revision:
        return
    db.execute("""CREATE TABLE IF NOT EXISTS demand209(
        channel TEXT, start TEXT, end TEXT, revision TEXT, payload TEXT,
        PRIMARY KEY(channel,start,end))""")
    rows=[[r['sku'],r.get('sold'),r.get('availableDays')] for r in report['items']]
    db.execute("""INSERT INTO demand209 VALUES(?,?,?,?,?)
        ON CONFLICT(channel,start,end) DO UPDATE SET revision=excluded.revision,payload=excluded.payload
        WHERE demand209.revision<>excluded.revision""",
        (channel,report['start'],report['end'],revision,json.dumps(rows,ensure_ascii=False)))
    db.execute("""DELETE FROM demand209 WHERE channel=? AND rowid NOT IN
        (SELECT rowid FROM demand209 WHERE channel=? ORDER BY end DESC,start DESC LIMIT 52)""",
        (channel,channel))


def restore(db,channel,report,revision):
    if not report or not db.execute("SELECT 1 FROM sqlite_master WHERE name='demand209' AND type='table'").fetchone():
        return
    by_sku={r['sku']:[] for r in report['items']}
    for start,end,rev,payload in db.execute(
            "SELECT start,end,revision,payload FROM demand209 WHERE channel=? AND start<=? ORDER BY end,start",
            (channel,report['end'])):
        days=(date.fromisoformat(end)-date.fromisoformat(start)).days+1
        for sku,sold,available in json.loads(payload):
            if sku in by_sku:
                by_sku[sku].append(dict(start=start,end=end,revision=rev,days=days,
                                        sold=sold,availableDays=available))
    from .backtest214 import controls, evaluate
    pairs = controls(by_sku)
    for item in report['items']:
        item.pop('check214', None)
        records=by_sku[item['sku']]
        if len(records)<2 or type(item.get('sold')) is not int:
            continue
        chain=windows([r for r in records if r['sold'] is not None],report['end'])
        if not chain or chain[-1]['revision']!=revision:
            item['conflict209']=True
            continue
        observed=[]
        for row in reversed(chain):
            if row['days']!=row['availableDays'] or len(observed)>=3:
                break
            observed.append(row)
        if len(observed)<2:
            continue
        peer = None
        if records[-2:] == chain[-2:]:
            pair = pairs.get(tuple((r['start'],r['end']) for r in chain[-2:]))
            if pair and pair[2]>=3:
                peer = (pair[0]-chain[-2]['sold'],pair[1]-chain[-1]['sold'])
        item['check214'] = evaluate(chain,records,peer)
        days=sum(r['days'] for r in observed)
        sold=sum(r['sold'] for r in observed)
        safety=buffer(observed,item.get('lead'))
        target=date.fromisoformat(report['end'])+timedelta(days=1)
        last=(target.replace(day=28)+timedelta(days=4)).replace(day=1)-timedelta(days=1)
        ratio=season(records,target.isoformat(),last.isoformat()) if target.day==1 and date.fromisoformat(report['start']).day==1 and item['days']<=31 else None
        # The seasonal ratio refers to the previous month, not a trailing mean.
        base,span=(item['sold'],item['days']) if ratio else (sold,days)
        num,den=ratio or (1,1)
        # A February factor cannot be applied to the first days of March.
        adjusted=min(30,last.day)
        weighted=adjusted*num+(30-adjusted)*den
        expected=(base*weighted+span*den-1)//(span*den)
        item['history209']=dict(start=observed[-1]['start'],count=len(observed),days=days,
                               sold=sold,needed=expected+(safety or 0),buffer=safety,season=ratio)


from test_route212 import sample, transfer, replace_events, overview, sha256, sqlite3, json
from tasks.native_finance.learn213 import learn, ingest
import pytest


def event(m,market='ozon'):
    key=dict(market=market,store='7100',sku='A',batch=f'B{m}')
    period=dict(start=f'2026-{m:02}-01',end=f'2026-{m:02}-20')
    plan=dict(key,**period,decision='move',deadline=f'2026-{m:02}-05',forecast=5800,fee=1000,donor_loss=1200)
    base=dict(key,**period,measured=True,independent=True,comparable=True,complete=True,treated=False,
              contribution=10000,ref=f'control:{m}',batch=f'C{m}')
    fact=dict(plan,complete=True,applied_on=plan['deadline'],measured_through=plan['end'],
              ref=f'actual:{m}',contribution=15600,expense=1300,expense_ref=f'fee:{m}',
              donor_loss=1400,donor_ref=f'donor:{m}',baseline=base,revision=1)
    return dict(key,complete=True,selected213=plan,evidence213=[fact])


def seed_history(path,owner='demo'):
    key=sha256(json.dumps((owner,'ozon','ozon','7100')).encode()).hexdigest()
    with sqlite3.connect(path) as db:
        events=json.loads(db.execute('SELECT payload FROM transit210 WHERE channel=?',(key,)).fetchone()[0])
        for _ in range(2):
            replace_events(db,key,'ozon','7100',events+[event(m) for m in (7,8,9)])


def test_selection(tmp_path):
    path=tmp_path/'history.sqlite'
    sample(path)
    transfer(path)
    seed_history(path)
    view,=overview(str(path),[('ozon','demo','ozon','7100')],'demo')
    cal=view['calendar210']
    assert [q['net'] for q in cal['risks']['A']['choices']]==[5000,2900,2500]
    assert len(cal['learning'])==3
    h=cal['learning'][0]
    assert h['rating']['mae']==2900 and h['variance']==-2900
    assert h['drivers']==dict(margin=-2400,expense=-300,donor=-200)


@pytest.mark.parametrize('market',['wildberries','ozon','yandex'])
def test_revisions(market):
    db=sqlite3.connect(':memory:')
    e=event(7,market)
    def read(day='2026-08-01',channel='x'):
        return learn(db,channel,market,'7100',day,{})
    ingest(db,'x',[dict(e,evidence213=[])])
    assert read()[0]['status']=='hold'
    ingest(db,'x',[e])
    assert not read(channel='y')
    assert read('2026-07-04')[0]['status']=='pending'
    assert read()[0]['net']==2900
    f=e['evidence213'][0]
    ingest(db,'x',[dict(e,evidence213=[dict(f,expense=5)])])
    assert read()[0]['status']=='hold'
    ingest(db,'x',[dict(e,evidence213=[dict(f,revision=2,expense=1301)])])
    assert read()[0]['net']==2899
    with pytest.raises(ValueError):
        ingest(db,'x',[dict(e,selected213=dict(e['selected213'],forecast=1))])


def test_reused_source_and_negative_history():
    db=sqlite3.connect(':memory:')
    events=[event(i) for i in (6,7,8)]
    for e in events:
        e['evidence213'][0]['expense']=9000
    ingest(db,'x',events)
    risks={'A':dict(choices=[dict(kind='move',net=5800),dict(kind='fast',net=5000)])}
    learn(db,'x','ozon','7100','2026-09-30',risks)
    assert risks['A']['choices']==[dict(kind='fast',net=5000)]
    assert risks['A']['excluded213'][0]['net']==0
    e=event(9)
    e['evidence213'][0]['ref']='actual:6'
    ingest(db,'x',[e])
    history=learn(db,'x','ozon','7100','2026-09-30',{})
    assert sum('net' in h for h in history)==2
    assert history[0]['rating']['count']==2

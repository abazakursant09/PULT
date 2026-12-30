from test_risk211 import sample
from tasks.native_finance.owner_pulse import overview
from tasks.native_finance.planning210 import replace_events
from hashlib import sha256
import sqlite3
import json


def transfer(path,owner='demo',**edits):
    key=sha256(json.dumps((owner,'ozon','ozon','7100')).encode()).hexdigest()
    with sqlite3.connect(path) as db:
        events=json.loads(db.execute('SELECT payload FROM transit210 WHERE channel=?',(key,)).fetchone()[0])
        route=dict(market='yandex',store='910703',warehouse='Север',sku='A',
                   targetMarket='ozon',targetStore='7100',targetSku='A',batch='pending',
                   asof='2026-10-21',matched=True,confirmed=True,stock=10,demand=4,safety=1,committed=1,
                   donorGain=300,fee=1000,eta='2026-10-24')
        route.update(edits)
        events[0]['routes']=[route,route.copy(),dict(route,warehouse='Юг',fee=1800)]
        replace_events(db,key,'ozon','7100',events)
    view,=overview(str(path),[('ozon','demo','ozon','7100')],owner)
    assert view['signals']['portfolio']['items'][0]['buy208']['limit']==17
    return view['calendar210']['risks']['A']['choices']


def test_routes(tmp_path):
    path=tmp_path/'routes.sqlite'
    assert sample(path)['choices'][0]['net']==5000
    outcomes=transfer(path)
    assert [r['net'] for r in outcomes]==[5800,5000,5000],outcomes
    assert outcomes[0]['qty']==4 and 'Север' in outcomes[0]['label']
    for changes in [dict(stock=6),dict(safety=None),dict(matched=False),dict(targetStore='other'),
                    dict(batch='wrong'),dict(asof='2026-10-20'),dict(eta='2026-10-25')]:
        assert [r['kind'] for r in transfer(path,**changes)]==['fast']


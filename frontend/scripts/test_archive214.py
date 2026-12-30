import json
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest

from archive209 import restore209
from archive214 import restore214, save214


TARGET = '2026-02-01/2026-02-28'
SCOPE = ['a'*64, 'wildberries', 'shop1', TARGET]
OWNER = 'owner239:' + json.dumps(SCOPE)
FORECAST = 'forecast87:' + json.dumps(SCOPE)
RUB = json.dumps(['1 234,50', '0', '10.5'])


def draft():
    product = dict(sku='001', pack=2, barcode='4006381333931', qty=20)
    return dict(**product, store='shop1', target=TARGET, days=28, start='2026-01-31',
                low='8000', base='9900', high='12000', raw='10000', unit='500',
                stock=9, cost=400, cap=15,
                history=[dict(month='2026-01-01/2026-01-31', qty=19, profit=9400, error='-100')],
                basis=dict(**product, base='10000', sales='22000', commission='3000',
                           logistics='1000', refunds=None, cogs='8000', ads=None, extra='0'))


def test_reopen214(tmp_path):
    path = tmp_path/'offline.sqlite'
    values = {OWNER:RUB, FORECAST:json.dumps([draft()])}
    assert restore214(path, 'first') == {}
    assert save214(path, 'first', values) == 1
    reopened = Path(str(path))
    assert restore214(reopened, 'first') == values == restore209(path, 'first')
    assert save214(reopened, 'first', dict(reversed(list(values.items())))) == 1
    changed = {**values, OWNER:'["0","100000000.00","3,05"]'}
    assert save214(path, 'first', changed) == 2
    assert restore214(path, 'first') == changed
    with closing(sqlite3.connect(path)) as db:
        rows = db.execute('SELECT rev,payload FROM snapshots209 ORDER BY rev').fetchall()
    assert [(rev,json.loads(data)) for rev,data in rows] == [(1,values),(2,changed)]


def test_scope214(tmp_path):
    path = tmp_path/'archive.sqlite'
    save214(path, 'first', {OWNER:RUB})
    assert not restore214(path, 'other')
    for account,key in [('other',OWNER), ('first',OWNER.replace('shop1','shop2')),
                        ('first',OWNER.replace('wildberries','ozon'))]:
        with pytest.raises(ValueError):
            save214(path, account, {key:RUB})
    second = OWNER.replace('a'*64,'b'*64)
    assert save214(path, 'other', {second:RUB}) == 1
    assert restore214(path, 'other') == {second:RUB}
    assert restore214(path, 'first') == {OWNER:RUB}


def test_malformed214(tmp_path):
    path = tmp_path/'archive.sqlite'
    save214(path, 'first', {OWNER:RUB})
    for bad in ['{}','[','["1","2"]','["1","2",0]','["1","2","3","4"]',
                '["-1","0","0"]','["0.001","0","0"]','["100000000.01","0","0"]',
                '["1 00","0","0"]','["token","0","0"]']:
        with pytest.raises(ValueError):
            save214(path, 'first', {OWNER:bad})
    for patch in [dict(store='other'),dict(target='2026-01-01/2026-01-31'),
                  dict(basis={**draft()['basis'],'sku':'002'}),dict(history=[{}])]:
        with pytest.raises(ValueError):
            save214(path, 'first', {FORECAST:json.dumps([{**draft(),**patch}])})
    assert restore214(path, 'first') == {OWNER:RUB}
    assert save214(path, 'first', {OWNER:RUB}) == 1

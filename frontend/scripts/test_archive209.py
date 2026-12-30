import json

import pytest

from archive209 import restore209, save209


P = '2026-01-01/2026-01-31'


def snapshot():
    base = ['a'*64, 'ozon', 'shop1']
    return {
        'cost82:'+json.dumps(base): json.dumps({json.dumps(['sku', P, None, None]): [1200, 0]}),
        'choice148:'+json.dumps(base+[P]): json.dumps([dict(sku='sku', period=P, title='Цена',
            action='Сверьте расходы', basis=json.dumps(['sku', P, None, None]+[100]*10))], ensure_ascii=False),
        'forecast87:'+json.dumps(base+[P]): json.dumps([dict(store='shop1', sku='sku', target=P,
            barcode=None, pack=None, low='-50', base='100', high='200', qty=1, days=31,
            start='2025-12-31', stock=2, cost=1200, unit='100')]),
    }


def test_revisions(tmp_path):
    db = tmp_path/'archive.sqlite'
    assert restore209(db, 'seller') == {}
    data = snapshot()
    assert save209(db, 'seller', data) == 1
    assert save209(db, 'seller', dict(reversed(list(data.items())))) == 1
    assert restore209(db, 'seller') == data
    assert restore209(db, 'other') == {}
    with pytest.raises(ValueError):
        save209(db, 'other', data)
    key = next(iter(data))
    other = key.replace('a'*64, 'b'*64).replace('shop1', 'shop2')
    assert save209(db, 'other', {other:data[key]}) == 1
    changed = {**data, key:data[key].replace('1200','1500')}
    assert save209(db, 'seller', changed) == 2
    assert restore209(db, 'other') == {other:data[key]}
    assert restore209(db, 'seller') == changed


def test_reject_atomic(tmp_path):
    db = tmp_path/'archive.sqlite'
    data = snapshot()
    save209(db, 'seller', data)
    cost, choice, forecast = data
    for key, value in [('token', 'secret'), ('cost82:[]', '{}'), (choice, 'not json'),
                       (forecast, data[forecast].replace('shop1','shop2')),
                       (cost, '{"password":"secret"}'), (cost, data[cost].replace('1200','-1')),
                       (choice, data[choice].replace('Сверьте расходы','Bearer synthetic')),
                       (cost.replace('shop1','shop2'), data[cost])]:
        with pytest.raises(ValueError):
            save209(db, 'seller', {**data, key:value})
        assert restore209(db, 'seller') == data
    assert save209(db, 'seller', data) == 1

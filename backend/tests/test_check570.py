import json
from hashlib import sha256

import pytest

from finance569.check570 import check570, scopes570


SHOP = ('one', 'ozon', '7100')
SECOND = ('two', 'yandex', '7200')
CHANNEL = sha256(b'["seller", "one", "ozon", "7100"]').hexdigest()
SCOPE = sha256(('cost-v1:' + CHANNEL).encode()).hexdigest()
PERIOD = '2026-05-01/2026-05-31'
PARTS = [SCOPE, 'ozon', 'one']
KEY = 'owner239:' + json.dumps(PARTS + [PERIOD])
VALUE = '["0","120,50","15"]'


def test_scope_filter_and_empty_access():
    assert scopes570('seller', []) == set()
    assert scopes570('seller', [SHOP, SHOP]) == {SCOPE}
    assert len(scopes570('seller', [SHOP, SECOND])) == 2
    assert check570('seller', [SHOP], KEY, VALUE) == SCOPE


@pytest.mark.parametrize('uid,shops', [
    ('other', [SHOP]), ('seller', []), ('seller', [('one', 'ozon', '7101')]),
    ('seller', [SECOND]), ('seller', [('one', 'yandex', '7100')]),
])
def test_unavailable_scope(uid, shops):
    assert SCOPE not in scopes570(uid, shops)
    with pytest.raises(ValueError):
        check570(uid, shops, KEY, VALUE)


@pytest.mark.parametrize('uid,shops', [
    ('', [SHOP]), (123, [SHOP]), ('seller', [SHOP, ('one', 'ozon', '7101')]),
    ('seller', [('one', 'ozon', '')]), ('seller', [list(SHOP)]), ('seller', None),
])
def test_invalid_registry(uid, shops):
    with pytest.raises(ValueError):
        scopes570(uid, shops)


@pytest.mark.parametrize('key,value', [
    (KEY.replace('one', 'two'), VALUE), (KEY.replace('ozon', 'yandex'), VALUE),
    (KEY.replace('owner239', 'unknown'), VALUE), (KEY.replace('05-31', '05-32'), VALUE),
    (KEY, '[0,"0","0"]'), (KEY, None), (KEY, VALUE + '[]'),
    (KEY, json.dumps(['0','0','0',json.dumps(
        ['expenses469:v1', SCOPE, 'ozon', 'two', PERIOD, True, []])])),
    (KEY.replace('owner239', 'forecast87'), '[{"sku":"x","sku":"y"}]'),
    (KEY.replace('owner239', 'choice148'), '[{"sku":"x"}]'),
])
def test_invalid_snapshot_even_with_authorized_hash(key, value):
    with pytest.raises(ValueError):
        check570('seller', [SHOP, SECOND], key, value)


def test_cost_and_empty_lists():
    key = 'cost82:' + json.dumps(PARTS)
    item = json.dumps(['001', PERIOD, None, 1])
    assert check570('seller', [SHOP], key, json.dumps({item: [100, 0]})) == SCOPE
    with pytest.raises(ValueError):
        check570('seller', [SHOP], key, json.dumps({item: [True, 0]}))
    for prefix in ('choice148', 'forecast87'):
        assert check570('seller', [SHOP], KEY.replace('owner239', prefix), '[]') == SCOPE

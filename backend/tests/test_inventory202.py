import json
import sqlite3
from contextlib import closing

import pytest
from test_signals201 import month, read, history, overview
from test_economy12 import wb_case, ym_case
from test_wb202 import sample as wb
from test_ozon202 import sample as ozon
from test_ym202 import sample as ym
from tasks.native_finance.xlsx import ReportError
from tasks.native_finance.inventory202 import combine


@pytest.mark.parametrize('market,fixture,stock,sku', [
    ('wildberries', wb_case, wb, '321'),
    ('ozon', lambda: [month('09','30',-18), month('10','31',-22)], ozon, '42'),
    ('yandex', ym_case, ym, 'test-sku')
])
def test_mixed(tmp_path, market, fixture, stock, sku):
    docs, snapshot = fixture(), stock()
    original = read(market, docs)
    files = [snapshot, *docs, snapshot]
    view = read(market, files)
    assert view['intake']['files'] == len(set(docs))+1
    assert view['documentReview']['documents'][0]['form'] == 'Остатки по складам'
    assert view['documentReview']['documents'][-1]['status'] == 'duplicate'
    assert view.get('comparison') == original.get('comparison')
    for key in ('skuBasis','skuLogistics','logisticsGrowth','adReview'):
        assert view[key] == original[key]
    signals = view['signals']
    assert signals['shortage']['lines'][0].startswith('Остатки на')
    assert sku in ' '.join(signals['shortage']['lines'] + signals['supply']['lines'])
    assert 'Файл 1,' in signals['shortage']['refs'][0]
    text = ' '.join(signals['shortage']['lines'])
    if market == 'wildberries':
        assert 'Коледино: 12' in text and 'Казань: 0' in text
        assert signals['supply']['status'] == 'hold'
    elif market == 'ozon':
        assert '12 ед.' in text and '186 полных' in text and 'календарных' in text
    else:
        assert '3 ед.' in text and 'покроет' not in text
    assert read(market, docs+[snapshot])['signals']['shortage']['lines'] == signals['shortage']['lines']
    path = str(tmp_path/'checks.sqlite')
    store = '910703' if market=='yandex' else '7100'
    checks = []
    for result, books in [(view,files), (original,docs)]:
        history(path, ('owner','demo',market,store),result,books)
        row, = overview(path,[('demo','Demo',market,store)],'owner')
        assert row['signals'] == result['signals']
        if market == 'wildberries':
            with closing(sqlite3.connect(path)) as db:
                payload, = db.execute("SELECT payload FROM trends_v1").fetchone()
                checks.append(json.loads(payload)['checks'])
    if market == 'wildberries':
        assert checks[0] and checks[0] == checks[1]
    with pytest.raises(ReportError):
        read(market,[snapshot])
    with pytest.raises(ReportError):
        read(market,[snapshot],shop='99999')


def test_conflicting_versions():
    row = dict(date='2024-01-31',sku='001',warehouse='A',available=3,ref='лист 1, строка 1')
    snapshots = [(b'a',[row]), (b'b',[dict(row, available=4)])]
    with pytest.raises(ReportError,match='Повтор SKU'):
        combine(snapshots,row['date'],{b'a':1,b'b':2})
    with pytest.raises(ReportError,match='снимок'):
        combine(snapshots[:1],'2024-01-30',{b'a':1})
    snapshots[1][1][0]['warehouse']='B'
    combined = combine(snapshots,row['date'],{b'a':1,b'b':2})
    assert [r['available'] for r in combined]==[3,4]

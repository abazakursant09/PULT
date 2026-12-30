import pytest
from test_history203 import read, financial, inventory
from tasks.native_finance.actions215 import reconcile


@pytest.mark.parametrize('market',['wildberries','ozon','yandex'])
def test_admitted(market):
    docs=financial(market)+inventory(market)
    def proof(files):
        return read(market,files)['signals']['portfolio']['actions215']
    a=proof(docs)
    assert not a['direct'] and 'приём' in a['message'],a
    assert proof(docs+[docs[0]])['message']==a['message']


def test_receipt_not_profit():
    item=dict(sku='A',batch='b',decision='fast',start='2026-01-01',deadline='2026-01-05',
              end='2026-01-20',forecast=5000,status='hold')
    qty={'A':dict(events=[dict(batch='b',qty=4)])}
    row=dict(market='ozon',store='7',sku='A',batch='b',qty=4,ref='r',kind='receipt',day='2026-01-02')
    def check(*rows):
        result,=reconcile([item],'ozon','7',qty,dict(direct=rows),'2026-02-01')
        assert 'net' not in result
        return result['arrival215']['status']
    assert check(row)=='matched'
    assert check(dict(row,store='other'))=='missing'
    assert check(dict(row,kind='sale'))=='missing'
    assert check(dict(row,qty=3))=='conflict'
    assert check(row,dict(row,ref='other'))=='conflict'

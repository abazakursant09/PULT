import pytest
from test_history203 import read
from test_ozon81 import full81 as oz
from test_wb81 import full81 as wb
from test_ym81 import full81 as ym
from tasks.native_finance.native81 import timeline


@pytest.mark.parametrize('market,make',[('wildberries',wb),('ozon',oz),('yandex',ym)])
def test_native_rows(market,make):
    docs=make()
    view=read(market,docs)
    items=view['native81']
    def amounts(rows):
        return {(r['sku'],r['period']):r['net'] for r in rows}
    assert len(items)>=2 and len(amounts(items))==len(items)
    assert any(r['net'] is not None for r in items)
    assert amounts(read(market,docs[::-1])['native81'])==amounts(items)
    print(market,amounts(items))


def test_history_replaced():
    past=dict(periods=['jan','feb'],native81=[dict(period='jan',sku='x',net=1),dict(period='feb',sku='x',net=2)])
    now=dict(periods=['feb','mar'],native81=[dict(period='feb',sku='x',net=3),dict(period='mar',sku='x',net=4)])
    assert sorted(r['net'] for r in timeline([now,now,past]))==[1,3,4]
    assert timeline([dict(periods=['jan','feb']),past])==[]

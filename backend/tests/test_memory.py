import pytest
from tasks.native_finance.seller_memory import MemoryChange,update,historical_returns,read_memory
import sqlite3

def test_expense_scope_and_replacement():
    from test_economy12 import read,wb_case,ym_case
    for market,books,replacement in [('wildberries',wb_case(),wb_case(True)),('yandex',ym_case(),ym_case(True))]:
        audit=read(market,books)['itemAudit']
        corrected=read(market,replacement)['itemAudit']
        assert audit['owner']['period']==corrected['owner']['period']
        assert audit['owner']!=corrected['owner']
        state=dict(version=0,prices=[],journal=[])
        change=MemoryChange(version=0,revision='first',expenses=['0','5,01'],complete=True)
        update(state,dict(revision='first',itemAudit=audit),change)
        saved=state['expenses'][corrected['owner']['period']]
        assert saved['values']==['0','5,01'] and saved['revision']!='second'
        with pytest.raises(ValueError):
            update(state,dict(revision='second',itemAudit=corrected),change.model_copy(update={'version':1}))
        assert len(state['expenses'])==1

def test_prices():
    with sqlite3.connect(':memory:') as db:
        state=read_memory(db,'synthetic')
    report=dict(revision='a',itemAudit=dict(items=[dict(sku='1',qty=4,period='2026-01-01/2026-01-31')]))
    price=dict(sku='1',unit='пара',pack='2',price='12,12')
    first=MemoryChange(version=0,revision='a',prices=[price])
    update(state,report,first)
    with pytest.raises(ValueError):
        update(state,report,first)
    report.update(revision='b')
    report['itemAudit']['items'][0]['period']='2026-02-01/2026-02-28'
    with pytest.raises(ValueError):
        update(state,report,first.model_copy(update=dict(version=1)))
    update(state,report,MemoryChange(version=1,revision='b',prices=[dict(price,price='90')]))
    r=dict(saleOn='2026-01-10',sku='1',saleKey='s',key='r',returnedUnits=1,period='2026-03')
    later=dict(r,key='b',returnedUnits=2,period='2026-04')
    a,b=historical_returns([r,r,later],state['prices'])
    assert '24,24' in a and '48,48' in b
    assert 'нет цены' in historical_returns([dict(r,saleOn='2025-12-30')],state['prices'])[0]
    assert 'расходятся' in historical_returns([r,dict(r,returnedUnits=2)],state['prices'])[0]
    assert 'нужна связь' in historical_returns([dict(r,saleKey=None)],state['prices'])[0]


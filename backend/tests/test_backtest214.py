from datetime import date, timedelta
import sqlite3

from tasks.native_finance.demand209 import remember, restore
from tasks.native_finance.owner_pulse import overview
from test_route212 import sample, transfer
from test_learning213 import seed_history
from test_history203 import financial,inventory,read
import pytest


def test_history_and_context():
    db=sqlite3.connect(':memory:')
    for i in range(6):
        start=date(2026,1,1)+timedelta(days=7*i)
        items=[dict(sku=k,sold=v,days=7,availableDays=7,lead=7) for k,v in
               [('A',7*(i+1)),('B',7),('C',7 if i!=5 else 21)]]
        report=dict(status='ok',start=str(start),end=str(start+timedelta(days=6)),items=items)
        remember(db,'s',str(i),report)
    restore(db,'s',report,'5')
    result=items[0]['check214']
    assert result['model']=='recent' and result['periods']==3 and result['next30']==180
    assert result['errors']==[21,42]
    assert result['context']['trend']==35 and result['context']['residual']==-28
    items[0]['sold']=0
    remember(db,'s','corrected',report)
    restore(db,'s',report,'corrected')
    assert items[0]['check214']['periods']==3
    assert items[0]['check214']['sold']==0


def test_plan_history(tmp_path):
    path=tmp_path/'synthetic.sqlite'
    sample(path)
    transfer(path)
    seed_history(path)
    view,=overview(str(path),[('ozon','Demo','ozon','7100')],'demo')
    result=view['calendar210']
    assert result['totals214']==dict(net=8700,forecast=17400,variance=-8700,count=3,pending=0)
    fast,move,_=result['risks']['A']['choices']
    assert fast['snapshot']['forecast']==5000 and fast['trust']['level']=='unknown'
    assert move['snapshot']['donor_loss']==1200 and move['snapshot']['forecast']==2900
    assert move['trust']['level']=='low'


@pytest.mark.parametrize('market',['wildberries','yandex','ozon'])
def test_native_books_without_intervention_proof(market):
    portfolio=read(market,financial(market)+inventory(market))['signals']['portfolio']
    db=sqlite3.connect(':memory:')
    remember(db,'s','1',portfolio)
    restore(db,'s',portfolio,'1')
    assert all('check214' not in i for i in portfolio['items'])
    assert not db.execute("SELECT 1 FROM sqlite_master WHERE name IN ('facts213','freeze213')").fetchone()

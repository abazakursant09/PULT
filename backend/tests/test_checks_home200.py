from importlib import import_module
import re

import pytest
from test_selfservice import read, reports
from tasks.native_finance import insights200

@pytest.mark.parametrize('name',['delivery','campaign','funnel'])
def test_linked_set(name):
    example=import_module(f'test_{name}_bridge200').example
    supported=[]
    for market in ('ozon','wildberries','yandex'):
        files=example(market)
        if not files:
            continue
        supported.append(market)
        check=read(market,files)['insights'][name]
        assert check['status']=='ok' and check['refs'],check
        reverse=read(market,files[::-1]+[files[0]])['insights'][name]
        # Reordering must move the source file number, not the sheet, row or amount.
        def mirror(m):
            return m[1]+str(len(files)+1-int(m[2]))
        for field in ('lines','refs'):
            reverse[field]=[re.sub(r'(XLSX №|Файл )(\d+)',mirror,s) for s in reverse[field]]
        assert reverse==check
        if name=='funnel':
            more=read(market,[files[0],*files])['insights'][name]
            assert more['lines']==check['lines']
            assert more['refs'][0].startswith(f'Файл {len(files)+1},')
    assert supported

@pytest.mark.parametrize('market',['wildberries','ozon','yandex'])
def test_missing(market):
    files,_=reports(market)
    checks=read(market,files)['insights']
    assert set(checks)=={'delivery','campaign','funnel'}
    assert all(c['status']=='hold' and c['lines'] for c in checks.values()),checks

def test_no_anomaly_is_not_missing():
    from test_delivery_bridge200 import _file
    files=[_file('ozon',m,last=110) for m in ['07','08']]
    check=read('ozon',files)['insights']['delivery']
    assert check['status']=='ok' and check['refs'] and 'Сигналов: 0' in check['lines'][0]

def test_independent_failures(monkeypatch):
    def fail(*args):
        raise ValueError
    monkeypatch.setattr(insights200.delivery_bridge200,'project',fail)
    monkeypatch.setattr(insights200.campaign_bridge200,'project',lambda *a:dict(status='ok',lines=['no proof'],refs=[]))
    monkeypatch.setattr(insights200.funnel_bridge200,'project',lambda *a:dict(status='ok',lines=['valid'],refs=['line 4']))
    checks=insights200.project('ozon','7100',{}, {})
    assert checks['delivery']['status']==checks['campaign']['status']=='hold'
    assert checks['funnel']['status']=='ok'


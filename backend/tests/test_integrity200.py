"""Synthetic controls: a balanced subtotal alone cannot prove completeness."""
from collections import defaultdict
from types import SimpleNamespace

import pytest

from tasks.native_finance import item_bridge
from test_economy12 import read, wb_case, ym_case
from test_expense_audit import ozon_control


def test_footer_is_not_full_period_evidence():
    note = ozon_control(92)
    assert 'Итог XLSX совпал' in note and 'полнота периода не подтверждена' in note


def test_document_controls():
    wb = read('wildberries', wb_case(True))['itemAudit']
    assert wb['owner']['gaps'] and not wb['owner']['covered']
    assert wb['items'] and all(i['limited'] for i in wb['items'])
    ym = read('yandex', ym_case())['itemAudit']
    assert ym['owner']['covered'] and not ym['owner']['gaps']
    assert ym['items'] and not any(i['limited'] for i in ym['items'])


@pytest.mark.parametrize('case', ['cent', 'subtotal', 'period', 'missing', 'ref', 'source', 'unknown'])
def test_no_false_completion(monkeypatch, case):
    month = '2026-05'
    ledger = SimpleNamespace(scope=month, total='10', reported_total='10')
    service = SimpleNamespace(scope=month, total='1', reported_total='1')

    def synthetic(books, period, proof):
        proof.extend([ledger, service, []])
        return defaultdict(dict), {}, set()

    monkeypatch.setattr(item_bridge, 'ym_rows', synthetic)
    goods = dict(sku='A', realization='10', refs=[1])
    line = dict(sku='A', before='10', drag='1', after='9', status='reduced', refs=[2])
    logistics = dict(rows=[line], period=month, unmatched=0)
    if case == 'cent':
        service.total = service.reported_total = '1.01'
    elif case == 'subtotal':
        ledger.reported_total = '10.01'
    elif case == 'period':
        logistics['period'] = '2026-04'
    elif case == 'missing':
        service.reported_total = None
    elif case == 'ref':
        goods['refs'] = []
    elif case == 'source':
        goods['realization'] = '10.01'
    else:
        logistics.pop('unmatched')
    result = item_bridge.project('yandex', 'synthetic', {}, dict(
        skuBasis=dict(rows=[goods], period=month), skuLogistics=logistics))
    assert not result['owner']['covered'] and result['owner']['gaps']
    assert all(r['limited'] for r in result['items'])
    assert not any('сошлись' in n for n in result['notes'])
    if case == 'cent':
        assert result['items'] and any('расхождение 0,01' in n for n in result['notes'])

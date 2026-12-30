import pytest

from tasks.native_finance.unit208 import unit


def snapshot(amount=701):
    period = '2026-05'
    report = dict(start='2026-05-01', end='2026-05-31',
                  items=[dict(sku='A', market='yandex', sold=99)])
    audit = dict(owner=dict(period=period, covered=True, shared='0', gaps=[]),
                 items=[dict(sku='A', period=period, qty=None, amount=amount,
                             delivery=50, fees={'fee': 10})])
    price = dict(sku='A', revision='r', period=period, price='1', pack='2', qty='3')
    memory = dict(prices=[price], expenses={period: dict(
        revision='r', complete=True, values=['0.10', '0.20'])})
    return report, audit, memory


@pytest.mark.parametrize('amount,expected', [(701, 3), (690, 0), (689, -1)])
def test_floor_after_all_costs(amount, expected):
    result = unit(*snapshot(amount), 'r', {})['A']
    assert result['gain'] == expected and result['qty'] == 3


@pytest.mark.parametrize('case', ['incomplete', 'limited', 'gap', 'period', 'revision',
                                  'audit_only', 'conflict', 'zero', 'duplicate'])
def test_no_proxy_quantities(case):
    report, audit, memory = snapshot()
    price = memory['prices'][0]
    row = audit['items'][0]
    if case == 'incomplete':
        memory['expenses']['2026-05']['complete'] = False
    elif case == 'limited':
        row['limited'] = True
    elif case == 'gap':
        audit['owner']['gaps'] = ['доставка']
    elif case == 'period':
        price['period'] = '2026-04'
    elif case == 'revision':
        price['revision'] = 'old'
    elif case == 'audit_only':
        row['qty'] = 3
        memory['prices'].append(dict(price, qty=None))
    elif case == 'conflict':
        row['qty'] = 2
    elif case == 'zero':
        price['qty'] = '0'
    else:
        report['items'] *= 2
    result = unit(report, audit, memory, 'r', {})['A']
    assert result['gain'] is None and result['qty'] is None and result['reason']


def test_latest_edit_within_revision_only():
    report, audit, memory = snapshot()
    price = memory['prices'][0]
    memory['prices'].extend([dict(price, qty='2'), dict(price, revision='old', qty='8')])
    result = unit(report, audit, memory, 'r', {})['A']
    assert (result['qty'], result['gain']) == (2, 105)

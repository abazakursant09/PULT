from copy import deepcopy

from tasks.native_finance.ym331 import extract
from test_economy12 import ym_case
from test_selfservice import read


def test_ym_actual_intake_reconciles_signed_adjustments_once():
    view = read('yandex', ym_case())
    before = deepcopy(view)
    rows = extract(view)
    assert view == before
    item, = [r for r in rows if r['sku'] == 'test-sku']
    assert set(item) == {'sku', 'title', 'detail', 'action', 'amount', 'status'}
    # 89 buyer payment - 70 delivery - 5 placement + 4 compensation - 1 reversal.
    assert item['status'] == 'fact' and item['amount'] == 1700
    assert 'не прибыль' in item['detail']
    assert view['skuBasis']['rows'][0]['refs'][0] in item['detail']
    assert view['skuLogistics']['rows'][0]['refs'][0] in item['detail']
    assert 'Компенсации со сторно' in item['detail']
    for source, field in [('skuBasis', 'rows'), ('skuLogistics', 'rows'), ('itemAudit', 'items')]:
        view[source][field] *= 2
    assert extract(view) == rows


def test_unassigned_charge_is_not_allocated_to_sku():
    rows = extract(read('yandex', ym_case(other=True)))
    assert any(not r['sku'] and 'вне SKU' in r['detail'] for r in rows)
    assert any(r['sku'] == 'test-sku' and r['status'] == 'check' for r in rows)
    assert all(r['amount'] is None for r in rows)


def test_disagreement_invalidates_result_even_for_one_kopeck():
    original = read('yandex', ym_case())
    for section, field, key, value in [
        ('skuBasis', 'rows', 'realization', '89,01 ₽'),
        ('skuLogistics', 'rows', 'drag', '70,01 ₽'),
        ('itemAudit', 'items', 'delivery', 7001),
        ('itemAudit', 'items', 'fees', {'Размещение': True}),
        ('itemAudit', 'items', 'period', '2026-04'),
    ]:
        view = deepcopy(original)
        view[section][field][0][key] = value
        assert any(r['status'] == 'check' and r['amount'] is None and 'Расхождение' in r['title']
                   for r in extract(view))
    view = deepcopy(original)
    view['skuBasis']['rows'].append(dict(view['skuBasis']['rows'][0], realization='0,00 ₽'))
    assert all(r['amount'] is None for r in extract(view))


def test_missing_links_and_foreign_market():
    view = read('yandex', ym_case())
    view['skuLogistics']['rows'] = []
    assert any(r['status'] == 'hold' and r['amount'] is None for r in extract(view))
    view['skuBasis']['rows'] = []
    assert extract(view)[0]['status'] == 'hold'
    assert extract({'intake': {'market': 'ozon'}}) == []


def _large_view():
    view = read('yandex', ym_case())
    for section, field in [('skuBasis', 'rows'), ('skuLogistics', 'rows'), ('itemAudit', 'items')]:
        sample = view[section][field][0]
        rows = []
        for i in range(180):
            row = dict(deepcopy(sample), sku=f'S{i}')
            if 'refs' in row:
                row['refs'] = [f'{ref} · S{i}' for ref in row['refs']]
            rows.append(row)
        view[section][field] = rows
    return view


def test_all_skus_and_late_replays_count_once():
    view = _large_view()
    for section, field in [('skuBasis', 'rows'), ('skuLogistics', 'rows'), ('itemAudit', 'items')]:
        rows = view[section][field]
        rows.extend([deepcopy(rows[-1]), deepcopy(rows[0])])
    rows = extract(view)
    assert [r['sku'] for r in rows] == [f'S{i}' for i in range(180)]
    assert all(r['status'] == 'fact' and r['amount'] == 1700 for r in rows)
    assert sum(r['amount'] for r in rows) == 180 * 1700


def test_late_conflicts_and_incomplete_tail_are_local():
    view = _large_view()
    goods = view['skuBasis']['rows']
    routes = view['skuLogistics']['rows']
    audit = view['itemAudit']['items']
    goods.append(dict(goods[0], realization='89,01 ₽'))
    routes.append(dict(routes[150], drag='70,01 ₽'))
    audit.pop()
    audit.append(dict(audit[170], fees={}))
    audit.append(dict(audit[1], delivery=7000.0))
    rows = extract(view)
    assert len(rows) == 180
    assert {r['sku'] for r in rows if r['amount'] is None} == {'S0', 'S1', 'S150', 'S170', 'S179'}
    assert all(r['status'] == 'check' if r['amount'] is None else r['amount'] == 1700 for r in rows)


def test_logistics_cannot_be_charged_again_as_a_service():
    view = read('yandex', ym_case())
    view['itemAudit']['items'][0]['fees']['Логистика'] = 7000
    row, = extract(view)
    assert row['status'] == 'check' and row['amount'] is None


def test_truncated_upstream_audit_does_not_hide_uncovered_skus():
    view = _large_view()
    del view['itemAudit']['items'][100:]
    view['itemAudit']['owner'].update(covered=False, gaps=['охват SKU и логистики'])
    rows = [r for r in extract(view) if r['sku']]
    assert len(rows) == 180
    assert all(r['amount'] is None and r['status'] == 'check' for r in rows)
    assert rows[-1]['sku'] == 'S179' and 'логистика' in rows[-1]['title']

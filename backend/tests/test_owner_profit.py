import json
import pytest
from test_pilot_margin import demo
from test_owner_watch import stage
from tasks.native_finance.owner_profit import project
from tasks.native_finance.pilot_report import fingerprint


@pytest.mark.parametrize('bad', ['return', 'shared', 'quantity', 'unknown', 'gap', 'ok'])
def test_direct(bad):
    from datetime import date
    from decimal import Decimal
    from tasks.native_finance.owner_profit import direct_pair
    books = []
    for m in (7, 8):
        lines = [(0, ('Сумма реализации', 'A', Decimal('250.01'), 4, 2)),
                 (1, ('Логистика', 'A', Decimal('-20.02'), 5, None)),
                 (2, ('Оплата за клик', 'A', Decimal('-4.99'), 6, None))]
        books.append(((date(2026,m,1), date(2026,m,31)), {}, lines, {}))
    if bad == 'return':
        lines.append((3, ('Возврат', 'A', -125, 7, None)))
    if bad == 'shared':
        lines.append((3, ('Логистика', '', -10, 7, None)))
    if bad == 'unknown':
        lines.append((3, ('Прочее', 'A', -10, 7, None)))
    if bad == 'quantity':
        lines.append((3, ('Сумма реализации', 'A', 50, 7, None)))
    if bad == 'gap':
        books[1] = ((date(2026,8,2), date(2026,8,31)), {}, lines, {})
    projected = direct_pair(books[::-1])
    if bad == 'ok':
        p = projected[0]['pair'][1]
        assert p['sales']-p['ads']-p['delivery'] == 22500
    else:
        assert projected is None


def fixture(m, periods):
    data = demo(dict(wildberries='wb', ozon='ozon', yandex='ym')[m])
    data.update(complete=True, periods=periods)
    for r in data['rows']:
        r.pop('cost', None)
        r.pop('costSource', None)
        if r['article'] == 'Прочие переменные':
            r['category'] = 'other'
    return data


def prepare(m, sample, registry, config):
    binding, _ = stage(m, sample, 0, registry, config)
    doc = json.loads(config.read_text())
    doc['shops'][0]['supplements'] = dict(owner='demo', binding=fingerprint(binding),
                                          margin=fixture(m, binding[2]))
    config.write_text(json.dumps(doc))


@pytest.mark.parametrize('m', ['wildberries','ozon','yandex'])
def test_controls(m):
    binding = [m, '7', ['2026-07-01/2026-07-31','2026-08-01/2026-08-31']]
    d = fixture(m, binding[2])
    extra = dict(owner='demo', binding=fingerprint(binding), margin=d)
    def calc():
        return project(binding, 'demo', extra)
    a, b, c = calc()
    assert a['pair'][1]['previous'] == 1 and not a['pair'][1]['current']
    assert b['pair'][1]['fee'] == 0 and c['pair'][1]['fee'] == 1000
    assert not project(binding, 'other', extra)
    d['rows'].append(d['rows'][0].copy())
    assert calc() == [a,b,c]
    d['rows'][-1]['amount'] += 1
    assert calc() is None
    d['rows'].pop()
    r = next(r for r in d['rows'] if r.get('category'))
    r['category'] = 'ads'
    assert calc()[0]['pair'][0]['ads'] == -100 and not calc()[0]['pair'][0]['other']
    r['category'] = None
    assert calc() is None
    r['category'] = 'other'
    d['products']['Кружка']['controls'][1]['Логистика']['total'] += 1
    assert calc() is None

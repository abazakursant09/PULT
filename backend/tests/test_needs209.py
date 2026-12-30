import pytest

from tasks.native_finance.needs209 import needs


def hints(market='ozon', **item):
    return needs(market, '2026-05-01', '2026-05-31', item)


@pytest.mark.parametrize('limit', [0, 3])
def test_no_requests_for_resolved_limit(limit):
    assert hints(buy208=dict(limit=limit, gain=None)) == []


@pytest.mark.parametrize('market,word', [
    ('wildberries', 'детализацию WB'), ('ozon', 'начислений'), ('yandex', 'платежей'),
])
def test_missing_sources(market, word):
    result = hints(market, days=31, balance=15, buy208=dict(limit=None))
    text = ' '.join(result)
    assert word in text and '2026-05-01' in text and '2026-05-31' in text
    assert len(result) == len(set(result))
    assert text.count('количество в пути') == 1
    assert text.count('себестоимость единицы') == 1


def test_forecast_already_used_confirmed_quantity():
    assert hints(sold=None, stock=0, incoming=None, cost=300,
                 buy208=dict(limit=None, needed=4, gain=50)) == [
        'На 2026-05-31 подтвердите количество в пути в штуках.']


def test_zero_is_known_and_conflict_is_actionable():
    data = dict(sold=0, days=31, stock=0, cost=100)
    assert hints(auto207=data, incoming=0, availableDays=31,
                 buy208=dict(reason='Сверьте количество продаж и выкупленных единиц.')) == [
        '2026-05-01 — 2026-05-31: сверьте количество продаж и выкупленных единиц по SKU.']


def test_insufficient_period_not_a_missing_stock_file():
    result = hints(days=6, sold=0, stock=0, incoming=0, cost=100, buy208=dict(gain=20))
    assert len(result) == 1 and 'от 7 дней' in result[0]

from copy import deepcopy

from tasks.native_finance.ym331 import extract
from test_economy12 import ym_case
from test_selfservice import read


def _item(view):
    item, = [r for r in extract(view) if r['sku'] == 'test-sku']
    return item


def test_repeat_and_replacement_do_not_accumulate_credits():
    books = ym_case()
    first = read('yandex', books)
    repeated = read('yandex', books + [books[2], books[-1]])
    for view in (first, repeated):
        card = _item(view)
        assert card['amount'] == 1700  # 89 − 70 − 5 + (4 − 1)
        assert card['detail'].count('Компенсации со сторно: +3,00 ₽') == 1
    replacement = read('yandex', ym_case(other=True))
    assert _item(replacement)['amount'] is None
    assert _item(first)['amount'] == 1700


def test_partial_route_keeps_payment_and_observed_direction_only():
    view = read('yandex', ym_case())
    route = view['skuLogistics']['rows'][0]
    route['status'] = 'partial'
    for field in ('reverse', 'after', 'drag', 'before'):
        route.pop(field, None)
    view.pop('itemAudit', None)
    card = _item(view)
    assert card['amount'] is None and card['status'] == 'hold'
    assert '89,00 ₽' in card['detail'] and '70,00 ₽' in card['detail']
    assert 'Обратная доставка' not in card['detail']
    assert 'По стоимости услуг' in card['action'] and 'SKU' in card['action']


def test_conflict_only_blocks_dependent_totals():
    view = read('yandex', ym_case())
    items = view['itemAudit']['items']
    items.append(dict(items[0], fees={'Компенсации со сторно': -400}))
    card = _item(view)
    assert card['status'] == 'check' and card['amount'] is None
    assert 'После логистики 19,00 ₽' in card['detail']
    assert 'Компенсации со сторно:' not in card['detail']
    routes = view['skuLogistics']['rows']
    routes.append(dict(routes[0], drag='69,00 ₽'))
    card = _item(view)
    assert '89,00 ₽' in card['detail'] and 'После логистики' not in card['detail']
    goods = view['skuBasis']['rows']
    goods.append(dict(goods[0], realization='88,00 ₽'))
    assert '89,00 ₽' not in _item(view)['detail']


def test_missing_reports_explain_specific_links():
    view = read('yandex', ym_case())
    partial = deepcopy(view)
    partial.pop('itemAudit')
    card = _item(partial)
    assert card['amount'] is None and 'После логистики 19,00 ₽' in card['detail']
    for form, key in [('«По заказам»', 'поручения'), ('«О платежах»', 'транзакций')]:
        partial['skuBasis'] = {'rows': [], 'period': '2026-05', 'note': 'Нет формы ' + form}
        missing, = extract(partial)
        assert missing['status'] == 'hold' and missing['amount'] is None
        assert form in missing['action'] and key in missing['action']

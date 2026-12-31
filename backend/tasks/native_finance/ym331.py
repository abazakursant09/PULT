"""ЯМ: сверка уже принятых строк без повторного чтения документов."""
import re

from .ym_evidence import _SERVICES


# Доставка уже вычтена по skuLogistics. Платёж за услуги не является новой услугой.
_FEES = {name for key, name, _ in _SERVICES if key != 'ym_service_logistics'}
_CREDIT = 'Компенсации со сторно'


def _rub(n):
    return f"{'−' if n < 0 else ''}{abs(n) // 100},{abs(n) % 100:02d} ₽"


def _cents(value):
    if not isinstance(value, str) or not re.fullmatch(
        r'[−-]?(?:[0-9]+|[0-9]{1,3}(?:[ \u202f\xa0][0-9]{3})+),[0-9]{2}[ \xa0]₽', value
    ):
        raise ValueError
    return int(''.join(value[:-1].split()).replace(',', '').replace('−', '-'))


def _text(value):
    return isinstance(value, str) and bool(value) and value == value.strip()


def _refs(row):
    refs = row.get('refs')
    return [s for s in refs if _text(s)] if isinstance(refs, list) else []


def _card(sku, status, title, detail, action, amount=None):
    return dict(sku=sku, status=status, title=title, detail=detail, action=action, amount=amount)


def _missing(period, basis):
    note = basis.get('note') or 'Нет подтверждённых платежей по SKU.'
    if '«По заказам»' in note:
        action = 'Добавьте «По заказам»: нужны номер заказа, SKU, номер и дата платёжного поручения.'
    elif '«О платежах»' in note:
        action = 'Загрузите одну полную форму «О платежах» за месяц с контрольным итогом и строками транзакций.'
    else:
        action = ('Сверьте «О платежах» и «По заказам» одного магазина по SKU, заказу и поручению. '
                  'Для возврата из прошлого месяца добавьте исходный платёж.')
    return _card('', 'hold', 'Нет подтверждённых платежей ЯМ',
                 f'{period} · {note}' if period else note, action)


def _sku(sku, period, goods, route, audit, owner, conflict):
    refs = _refs(goods)
    if not refs:
        return _card(sku, 'hold', 'Нет ссылки на платёж', period,
                     'Сверьте заказ и SKU со строкой формы «О платежах».')
    parts = goods['realizationParts']
    sales, returns = _cents(parts['sales']), _cents(parts['returns'])
    net = _cents(goods['realization'])
    if min(sales, returns) < 0 or sales - returns != net:
        raise ValueError
    detail = (f'{period} · {"; ".join(refs[:3])}. Платежи {_rub(sales)} − денежные возвраты '
              f'{_rub(returns)} = {_rub(net)}. Это не число выкупов и не прибыль.')
    if 'route' in conflict:
        return _card(sku, 'check', 'Расхождение данных ЯМ: доставка', detail,
                     'Сверьте месяц и версии акта «По стоимости услуг». Не складывайте повторные строки.')
    if not route or route.get('status') == 'partial' or not _refs(route):
        if route and _refs(route):
            known = [f'{label}: {_rub(_cents(route[key]))}' for key, label in
                     [('forward', 'Прямая доставка'), ('reverse', 'Обратная доставка')] if key in route]
            if known:
                detail += f' {"; ".join(known)} · {_refs(route)[0]}. Охват неполный.'
        return _card(sku, 'hold', 'Платёж без полной связи с доставкой', detail,
                     f'Сверьте «По стоимости услуг» за {period} с «По заказам» по номеру заказа и SKU. '
                     'Отсутствие строки доставки не означает нулевую стоимость.')
    if route.get('status') not in ('reduced', 'crossed', 'deeper', 'no-drop'):
        raise ValueError
    delivery = _cents(route['drag'])
    forward, reverse = _cents(route['forward']), _cents(route['reverse'])
    if (min(forward, reverse) < 0 or forward + reverse != delivery or
            _cents(route['before']) != net or _cents(route['after']) != net - delivery):
        raise ValueError
    detail += (f' Доставка: прямая {_rub(forward)}, обратная {_rub(reverse)}. '
               f'{_refs(route)[0]}. После логистики {_rub(net - delivery)}, до прочих услуг.')
    if 'audit' in conflict:
        return _card(sku, 'check', 'Расхождение данных ЯМ: услуги', detail,
                     'Сверьте версии начислений и сторно за месяц. Оставьте один актуальный комплект.')
    if audit is None:
        return _card(sku, 'check', 'Проверены только платежи и логистика', detail,
                     'Сверьте размещение в «По стоимости услуг» и компенсации со сторно в «О платежах».')
    if (audit['period'] != period or type(audit['amount']) is not int or
            type(audit['delivery']) is not int or (audit['amount'], audit['delivery']) != (net, delivery)):
        raise ValueError
    fees = audit['fees']
    if not isinstance(fees, dict) or any(
        type(v) is not int or (v > 0 if k == _CREDIT else k not in _FEES or v < 0)
        for k, v in fees.items()
    ):
        raise ValueError
    services = [(k, v) for k, v in fees.items() if k != _CREDIT]
    if services:
        detail += ' ' + '; '.join(f'{k}: {_rub(v)}' for k, v in services) + '.'
    credit = -fees.get(_CREDIT, 0)
    if _CREDIT in fees:
        detail += f' {_CREDIT}: +{_rub(credit)} (сторно уже учтено).'
    balance = net - delivery - sum(v for _, v in services) + credit
    if abs(balance) > 2**53 - 1:
        raise ValueError
    if (audit.get('limited') is not False or owner.get('covered') is not True or
            owner.get('period') != period or owner.get('gaps')):
        return _card(sku, 'check', 'Неполная сверка услуг ЯМ', detail,
                     'Сверьте нераспределённые услуги и период акта. Не относите общий остаток на товар.')
    return _card(sku, 'fact', 'Остаток по связанным операциям ЯМ',
                 f'{detail} После учтённых услуг и компенсаций: {_rub(balance)}.',
                 'Сверьте себестоимость и расходы вне акта. Оплату услуг повторно не вычитайте.', balance)


def extract(view) -> list[dict]:
    if (view.get('intake') or {}).get('market', 'yandex') != 'yandex':
        return []
    basis = view.get('skuBasis') or {}
    period = basis.get('period')
    logistics = view.get('skuLogistics') or {}
    audit = view.get('itemAudit') or {}
    owner = audit.get('owner') or {}
    result = []
    if not isinstance(period, str) or not re.fullmatch(r'[0-9]{4}-(0[1-9]|1[0-2])', period) or not basis.get('rows'):
        return [_missing(period, basis)]
    if logistics.get('unmatched') or owner.get('gaps') or owner.get('shared') not in (None, '0', 0):
        owner = dict(owner, covered=False)
        notes = [n for n in audit.get('notes', []) if _text(n) and
                 (n.startswith('Сверка ЯМ') or 'вне SKU' in n)]
        result.append(_card('', 'check', 'Сверка ЯМ вне SKU', ' '.join(notes[:3]) or
                            'Есть операции без связи с товаром или неполное покрытие.',
                            'Сверьте контрольные итоги платежей и услуг. Не распределяйте разницу по SKU.'))

    # Все три источника уже агрегированы по SKU. Сначала прочитать их целиком:
    # конфликт в последней строке отменяет подтверждение первой, а не остальных SKU.
    groups = {}
    for field, rows in [('goods', basis.get('rows')), ('route', logistics.get('rows')), ('audit', audit.get('items'))]:
        for row in rows or []:
            sku = row.get('sku') if isinstance(row, dict) else None
            group = groups.setdefault(sku if _text(sku) else '', {'conflict': set()})
            if field not in group:
                group[field] = row
            elif group[field] != row:
                group['conflict'].add(field)
            elif field == 'audit' and isinstance(row, dict):
                # В Python 1 == True и 1 == 1.0, но это не одинаковые суммы.
                fees = row.get('fees')
                if (type(row.get('amount')) is not int or type(row.get('delivery')) is not int
                        or type(row.get('limited')) is not bool or not isinstance(fees, dict)
                        or any(type(v) is not int for v in fees.values())):
                    group['conflict'].add(field)
    for sku, group in groups.items():
        goods = group.get('goods')
        if not sku or not goods:
            result.append(_card(sku, 'hold', 'Нет связи с платежом ЯМ', f'{period}: не подтверждён SKU платежа.',
                                'Сверьте артикул, заказ и реквизиты платежа.'))
            continue
        try:
            conflict = group['conflict']
            if 'goods' in conflict:
                raise ValueError
            if 'route' in group and logistics.get('period') != period:
                conflict.add('route')
            result.append(_sku(sku, period, goods, group.get('route'), group.get('audit'), owner, conflict))
        except (ValueError, KeyError, TypeError):
            result.append(_card(sku, 'check', 'Расхождение данных ЯМ',
                                f'{period}: проверьте суммы, период и повторы. ' + ' '.join(_refs(goods)[:2]),
                                'Сверьте платежи минус возвраты, обе части доставки и суммы в акте услуг.'))
    return result

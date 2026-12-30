"""What the admitted financial sheets establish, not an inventory forecast."""
from collections import defaultdict
from datetime import date, timedelta

from .item_bridge import cents


def _realizations(market, basis):
    period = basis.get('period')
    if not period:
        return
    for row in basis.get('rows', []):
        sku = row.get('sku')
        refs = [ref for ref in row.get('refs', []) if ref and any(ch.isdigit() for ch in ref) and 'нет ненулевых' not in ref]
        if not sku or not refs:
            continue
        qty = row.get('retainedUnits')
        if type(qty) is int and qty > 0:
            yield sku, period, f'Выкупы после возвратов: {qty} ед.', refs
            continue
        parts = row.get('realizationParts') or {}
        if not parts.get('sales'):
            continue
        value = cents(parts['sales'])
        if value <= 0:
            continue
        label = 'Платежи покупателей' if market == 'yandex' else 'Продажи'
        yield (sku, period, f'{label} до возвратов: {value // 100},{value % 100:02d} ₽. '
               'Количество единиц не подтверждено.', refs)


def _bookings(comparison):
    # The self-service Ozon adapter has checked the period and parsed row numbers.
    # Do not add these to the two corroborating realization forms.
    documents = comparison.get('reference388') or []
    if len(documents) != 2:
        return
    latest = max(documents, key=lambda doc: doc['month'])
    start = date.fromisoformat(latest['month'])
    period = f"{start} — {start + timedelta(days=latest['days'] - 1)}"
    sales = defaultdict(list)
    for event in latest['result']:
        _, kind, sku, quantity, amount, line = event[:6]
        if (kind == 'Сумма реализации' and sku and type(quantity) is int and quantity > 0
                and amount > 0 and type(line) is int and line > 0):
            sales[sku].append((line, quantity))
    for sku, entries in sales.items():
        qty = sum(q for _, q in entries)
        refs = [f'«По начислениям» {period} · лист 1 · строка {line}' for line, _ in entries]
        yield sku, period, f'По строкам реализации до возвратов: {qty} ед.', refs


_NEED = {
    'wildberries': 'Сверьте недельную сводку и детализацию WB: нужны продажи с кодом номенклатуры и количеством.',
    'ozon': 'Нужны строки «Сумма реализации» с SKU и количеством в начислениях Ozon или обе формы реализации.',
    'yandex': 'Сверьте «О платежах» и «По заказам» ЯМ: нужны совпавшие платежи с номером заказа и SKU.',
}


def project(market, store, books, preview):
    """ok describes sourced sales evidence only, never a shortage prediction."""
    if not store or not books or market not in _NEED:
        return dict(status='hold', lines=['Нужны проверенные отчёты одного магазина.'], refs=[])
    facts = list(_realizations(market, preview.get('skuBasis') or {}))
    if not facts and market == 'ozon':
        facts = list(_bookings(preview.get('comparison') or {}))
    if not facts:
        return dict(status='hold', lines=[_NEED[market]], refs=[])
    # Finance sheets cannot prove the seven available days per week required
    # by owner_plan.forecast. In particular a missing sale is not a stockout.
    lines = ['Дефицит и упущенная прибыль не оценены. Сверьте по SKU доступный остаток '
             'на дату по складам, резерв, количество и даты поступлений в пути и срок пополнения.',
             'Для прогноза нужны выкупы в единицах за 4 полные сопоставимые недели '
             'с подтверждённым наличием каждый день.']
    refs = []
    for sku, period, text, sources in sorted(facts, key=lambda f: str(f[0])):
        lines.append(f'{period} · SKU {sku} · {text} Источник: {sources[0]}')
        refs.extend(sources)
    return dict(status='ok', lines=lines, refs=list(dict.fromkeys(refs)))

"""Один принятый отчёт начислений Ozon. Реализацию второй раз не прибавляем."""
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from . import ozon
from .expense_audit import rub
from .model import identifier, money, norm, single_header
from .xlsx import ReportError


_LIMIT = 2**53 - 1
_HEADER = (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND)
_SALES = {'сумма реализации', 'выручка'}
_RETURNS = {'возврат выручки', 'возврат реализации', 'возврат суммы реализации'}


def _article(group, kind):
    if group == 'продажи' and kind in _SALES:
        return 'Продажи'
    if group == 'возвраты' and kind in _RETURNS:
        return 'Возвраты'
    if 'корректиров' in kind or 'сторно' in kind or kind.startswith('возврат комиссии'):
        return 'Корректировки'
    if group == 'вознаграждение ozon' or kind == 'комиссия за продажу':
        return 'Комиссия'
    if 'хранени' in kind or kind == 'размещение товаров на складах ozon':
        return 'Хранение'
    if group == 'услуги доставки':
        return 'Доставка'
    if group == 'продвижение и реклама':
        return 'Реклама'
    return 'Прочие начисления'


def _products(sheet, hit, period, file_no, tab):
    report = ozon.reconcile_accruals(sheet)
    if not report or report.reported_total not in (None, report.total):
        return []
    start, cols = hit
    header = sheet.rows[start][1]
    final, = [i for i, label in header.items() if norm(label) in ozon._FINAL]
    sku_col, = [i for i, label in header.items() if norm(label) == 'sku']
    units = [i for i, label in header.items() if norm(label) == 'количество']
    totals = defaultdict(lambda: defaultdict(int))
    quantities = defaultdict(int)
    bad_qty, bad_sales = set(), set()
    refs = defaultdict(list)
    gaps = defaultdict(set)
    shared = set()
    seen = set()
    rows = [(n, r) for n, r in sheet.rows[start + 1:] if any(v not in ('', None) for v in r.values())]
    if report.reported_total is not None:
        rows.pop()
    if len(rows) != report.rows:
        return []
    for n, row in rows:
        if n in seen:
            return []
        seen.add(n)
        date = ozon._booking_day(sheet.source_date(row.get(cols[ozon._BOOKED])))
        if not date or not period[:10] <= date.isoformat() <= period[-10:]:
            return []
        amount = int(money(row.get(final)) * 100)
        if row.get(sku_col) in (None, ''):
            if amount:
                shared.add('Есть начисления без SKU; они не распределены.')
            continue
        sku = identifier(row[sku_col])
        group, kind = norm(row[cols[ozon._GROUP]]), norm(row[cols[ozon._KIND]])
        article = _article(group, kind)
        refs[sku].append(f'Файл {file_no}, лист {tab}, строка {n}')
        totals[sku][article] += amount
        if article in ('Продажи', 'Возвраты'):
            sign = 1 if article == 'Продажи' else -1
            qty = row.get(units[0]) if len(units) == 1 else None
            if sign * amount <= 0:
                gaps[sku].add('Проверьте знак продаж или возврата.')
                bad_qty.add(sku)
                if sign == 1:
                    bad_sales.add(sku)
            if not isinstance(qty, Decimal) or not 0 < qty <= _LIMIT or qty != int(qty):
                gaps[sku].add('Не подтверждено количество продаж или возвратов.')
                bad_qty.add(sku)
            else:
                quantities[sku] += sign * int(qty)
        elif article == 'Прочие начисления':
            gaps[sku].add('Сверьте назначение прочих начислений.')
        elif article == 'Корректировки' and any(k in kind for k in ('реализац', 'выручк')):
            gaps[sku].add('Сверьте корректировку продаж с исходной операцией.')
            bad_qty.add(sku)
            bad_sales.add(sku)

    result = []
    for sku, parts in totals.items():
        missing = gaps[sku]
        if 'Продажи' not in parts:
            missing.add('Нет строки валовых продаж за период.')
        if quantities[sku] < 0 or quantities[sku] > _LIMIT:
            missing.add('Сверьте количество возвратов с исходными продажами.')
        qty = quantities[sku] if sku not in bad_qty and 'Продажи' in parts and 0 <= quantities[sku] <= _LIMIT else None
        sales = parts.get('Продажи')
        if sales is not None and (not 0 < sales <= _LIMIT or sku in bad_sales):
            sales = None
            qty = None
            missing.add('Не подтверждена сумма продаж.')
        missing.update(shared)
        balance = sum(parts.values())
        if abs(balance) > _LIMIT:
            missing.add('Итог превышает предел точного расчёта.')
            balance = None
        detail = '; '.join(f'{label}: {rub(value)}' for label, value in parts.items())
        if balance is not None:
            detail += f'. Остаток по связанным строкам до себестоимости: {rub(balance)}.'
        result.append(dict(sku=sku, period=period, amount=balance, qty=qty, sales=sales,
                           ads=-parts['Реклама'] if 'Реклама' in parts else None,
                           freight=-parts['Доставка'] if 'Доставка' in parts else None,
                           hasReturns='Возвраты' in parts,
                           complete=not missing, detail=detail, missing=sorted(missing), refs=refs[sku]))
    return result


def project(view, books) -> list[dict]:
    """Use only the latest selected window, never fall back to an older statement."""
    intake = view.get('intake') or {}
    periods = intake.get('periods')
    if intake.get('market', 'ozon') != 'ozon':
        return []
    # native_intake attaches intake.periods only after calling the adapter.
    windows = defaultdict(list)
    try:
        for file_no, sheets in enumerate(books.values(), 1):
            for tab, sheet in enumerate(sheets, 1):
                hit = single_header(sheet, _HEADER)
                if not hit:
                    continue
                _, bounds = ozon._coverage(sheet.rows[:hit[0]], monthly=False)
                if not bounds:
                    return []
                period = f'{bounds[0]}/{bounds[1]}'
                windows[period].append((sheet, hit, period, file_no, tab))
        period = max(periods or windows, default='')
        if not period or len(windows[period]) != 1:
            return []
        basis = (view.get('skuBasis') or {}).get('period')
        if basis and basis[:7] > period[:7]:
            return []
        rows = _products(*windows[period][0])
        selected = sorted(periods or windows)
        if len(selected) == 2 and len(windows[selected[0]]) == 1:
            a,b,c,d = (date.fromisoformat(x) for p in selected for x in p.split('/'))
            if b + timedelta(days=1) == c and b-a == d-c:
                previous = {r['sku']:r for r in _products(*windows[selected[0]][0])}
                for row in rows:
                    row['previous67'] = previous.get(row['sku'])
        return rows
    except (ReportError, ValueError, KeyError, TypeError, ArithmeticError):
        return []

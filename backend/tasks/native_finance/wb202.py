"""WB stock MODEL, not an attested native export. No extra seller columns.

One reported balance per WB article and warehouse. The normalized quantity
alone is not evidence that the balance excludes reservations.
"""
from datetime import datetime
import re

from .model import identifier, norm
from .xlsx import ReportError


def _date(sheet, value):
    raw = sheet.source_date(value)
    if isinstance(raw, str):
        for fmt in ('%Y-%m-%d', '%d.%m.%Y'):
            try:
                return datetime.strptime(raw.strip(), fmt).date().isoformat()
            except ValueError:
                pass
    raise ReportError('Нужна точная дата остатка WB.')


def _amount(raw):
    value = identifier(raw)
    if not re.fullmatch('[0-9]{1,15}', value):
        raise ReportError('Остаток WB должен быть целым неотрицательным числом.')
    return int(value)


def parse(sheets, store):
    """A single snapshot, possibly split across warehouse sheets."""
    return _parse(sheets, store, history=False)


def parse_history(sheets, store):
    """One date per stock sheet; retain workbook order and source coordinates."""
    return _parse(sheets, store, history=True)


def _parse(sheets, store, *, history):
    rows, seen = [], set()
    first_day = None
    required = ('артикул wb', 'склад', 'остаток')
    for tab, sheet in enumerate(sheets, 1):
        hits = [(i, row) for i, (_, row) in enumerate(sheet.rows[:40])
                if set(required).issubset(map(norm, row.values()))]
        if not hits:
            continue
        if len(hits) != 1:
            raise ReportError('Несколько таблиц остатков WB на одном листе.')
        start, head = hits[0]
        cols = {}
        for col, cell in head.items():
            label = norm(cell)
            if label in (*required, 'дата', 'id магазина'):
                if label in cols:
                    raise ReportError('Повторяется колонка в остатках WB.')
                cols[label] = col
        # Ignore only named, unused columns. A partial stock row or an
        # explicit shop/date must still pass all checks below.
        info = {col for col, cell in head.items() if norm(cell)} - set(cols.values())
        shops = set()
        if sheet.reviewed_shop is not None:
            shops.add(sheet.reviewed_shop)
        dates = set()
        for _, meta in sheet.rows[:start]:
            for k, label in meta.items():
                if norm(label) == 'id магазина':
                    shops.add(identifier(meta.get(k + 1)))
                elif norm(label) == 'дата':
                    dates.add(_date(sheet, meta.get(k + 1)))
        count = 0
        for number, row in sheet.rows[start + 1:]:
            if not any(k not in info and v not in (None, '') for k, v in row.items()):
                continue
            if 'id магазина' in cols:
                shops.add(identifier(row.get(cols['id магазина'])))
            if not store or shops != {store}:
                raise ReportError('Подтвердите ID магазина для остатков WB.')
            if 'дата' in cols:
                dates.add(_date(sheet, row.get(cols['дата'])))
            if len(dates) != 1:
                raise ReportError('Нужна одна подтверждённая дата остатков WB на каждом листе.')
            day = next(iter(dates))
            if first_day is None:
                first_day = day
            elif not history and day != first_day:
                raise ReportError('Нужна одна подтверждённая дата остатков WB.')
            sku = identifier(row.get(cols['артикул wb']))
            warehouse = identifier(row.get(cols['склад']))
            if not re.fullmatch('[1-9][0-9]{0,14}', sku) or norm(warehouse) in ('итого', 'всего', 'все склады'):
                raise ReportError('Нужны артикул WB и отдельный склад.')
            key = day, sku, norm(warehouse)
            if key in seen:
                raise ReportError('Повтор артикула WB на одном складе. Проверьте разбивку остатков.')
            seen.add(key)
            rows.append(dict(sku=sku, warehouse=warehouse, date=day,
                             available=_amount(row.get(cols['остаток'])),
                             reserved=None, incoming=None, ref=f'WB · лист {tab}, строка {number}'))
            count += 1
        if not count:
            raise ReportError('В таблице остатков WB нет данных.')
    return rows or None

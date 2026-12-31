"""Yandex Market stock snapshot MODEL, not validated against a seller export.

Only ID магазинов and Ваш SKU reuse verified native field names. The snapshot
layout is synthetic. No sales or per-store demand are copied into warehouse rows.
"""
import re
from decimal import Decimal

from . import yandex as ym
from .model import identifier, norm
from .xlsx import ReportError

_TITLE = 'остатки на складах'
_DATE = 'дата остатков'
_AVAILABLE = 'Доступно для продажи'


def _quantity(value, label, optional=False):
    if optional and value in (None, ''):
        return None
    if isinstance(value, Decimal) and value.is_finite() and 0 <= value < 10**15 and value == int(value):
        return int(value)
    if isinstance(value, str) and re.fullmatch('[0-9]{1,15}', value.strip()):
        return int(value)
    raise ReportError(f'ЯМ: «{label}» должно быть целым неотрицательным числом.')


def _values(row):
    return [v for _, v in sorted(row.items()) if v not in (None, '')]


def parse(sheets, store):
    """Keep the original single-date contract, including split warehouse sheets."""
    return _parse(sheets, store, history=False)


def parse_history(sheets, store):
    """Return dated snapshots oldest first, preserving original sheet/row references."""
    rows = _parse(sheets, store, history=True)
    return sorted(rows, key=lambda row: row['date']) if rows else None


def _parse(sheets, store, *, history):
    result = []
    seen = set()
    snapshot = None
    for tab, sheet in enumerate(sheets, 1):
        rows = [(n, row) for n, row in sheet.rows if _values(row)]
        if not rows:
            continue
        title = _values(rows[0][1])
        if len(title) != 1 or norm(title[0]) != _TITLE:
            if any({norm(ym._SKU), norm(_AVAILABLE)} <= {norm(v) for v in row.values()}
                   for _, row in rows[:3]):
                raise ReportError('ЯМ: не подтверждено название отчёта об остатках.')
            continue
        if not isinstance(store, str) or not re.fullmatch('[1-9][0-9]*', store):
            raise ReportError('ЯМ: укажите ID магазина.')
        if sheet.reviewed_shop is not None and sheet.reviewed_shop != store:
            raise ReportError('ЯМ: лист привязан к другому магазину.')
        meta = _values(rows[1][1]) if len(rows) > 1 else []
        if len(meta) != 2 or norm(meta[0]) != _DATE:
            raise ReportError('ЯМ: нужна дата остатков.')
        day = ym._day(sheet.source_date(meta[1]))
        if day is None:
            raise ReportError('ЯМ: нужна корректная дата остатков на каждом листе.')
        if not history and snapshot is not None and snapshot != day:
            raise ReportError('ЯМ: нужна единая корректная дата остатков.')
        snapshot = day
        if len(rows) < 4:
            raise ReportError('ЯМ: нет строк складских остатков.')
        header = rows[2][1]
        fields = (ym._STORE, ym._SKU, 'Склад', _AVAILABLE, 'В резерве', 'В пути')
        # Ignore unrelated informational columns. Ambiguous field names are
        # rejected by _column, including duplicate leaves under group headings.
        cols = [ym._column(header, name) for name in fields]
        date_col = ym._column(header, _DATE)
        for name, col in zip(fields[:4], cols[:4]):
            if col is None:
                raise ReportError(f'ЯМ: нужна колонка «{name}».')
        for n, row in rows[3:]:
            if date_col is not None and row.get(date_col) not in (None, ''):
                if ym._day(sheet.source_date(row[date_col])) != day:
                    raise ReportError('ЯМ: дата строки не совпадает с датой остатков листа.')
            shop, raw_sku, raw_warehouse, available, reserved, incoming = (row.get(c) for c in cols)
            if identifier(shop) != store:
                raise ReportError('ЯМ: ID магазина в остатках не совпадает.')
            sku, warehouse = identifier(raw_sku), identifier(raw_warehouse)
            key = day, sku, norm(warehouse)
            if key in seen:
                raise ReportError('ЯМ: повтор SKU на одном складе. Проверьте снимок остатков.')
            seen.add(key)
            result.append(dict(
                sku=sku, warehouse=warehouse, date=day.isoformat(),
                available=_quantity(available, _AVAILABLE),
                reserved=_quantity(reserved, 'В резерве', optional=True),
                incoming=_quantity(incoming, 'В пути', optional=True),
                ref=f'лист {tab}, строка {n}',
            ))
    return result or None

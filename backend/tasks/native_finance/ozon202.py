"""Ozon warehouse snapshot MODEL for synthetic XLSX; not a certified export."""
import re
from datetime import datetime
from decimal import Decimal

from .model import identifier, norm
from .xlsx import ReportError

_TITLE = "остатки на складах ozon"
_REQUIRED = ("sku", "склад", "доступно к продаже")
_OPTIONAL = ("в резерве", "в пути")
# Descriptive fields already recognized by local_accruals; never identity or counts.
_INFO = ("название товара", "наименование товара", "группа товаров", "категория товара", "артикул")


def _day(sheet, cell):
    raw = sheet.source_date(cell)
    if isinstance(raw, str):
        for fmt in ("%Y-%m-%d", "%d.%m.%Y"):
            try:
                day = datetime.strptime(raw.strip(), fmt).date()
            except ValueError:
                continue
            if day.strftime(fmt) == raw.strip():
                return day.isoformat()
    raise ReportError("Ozon: нужна точная дата остатков.")


def _count(cell, ref, optional=False):
    if optional and cell in (None, ""):
        return None
    if isinstance(cell, Decimal) and cell.is_finite() and 0 <= cell < 10**15 and cell == int(cell):
        return int(cell)
    if isinstance(cell, str) and re.fullmatch(r"[0-9]{1,15}", cell.strip()):
        return int(cell)
    raise ReportError(f"Ozon, {ref}: нужно целое неотрицательное количество.")


def _cells(row):
    return [v for _, v in sorted(row.items()) if v not in (None, "")]


def parse(sheets, store):
    """Return one dated snapshot, with no inference from order or financial rows."""
    return _parse(sheets, store, history=False)


def parse_history(sheets, store):
    """Oldest first; preserve workbook order and source references within a date."""
    return _parse(sheets, store, history=True)


def _parse(sheets, store, *, history):
    records = {}
    snapshot = None
    for index, sheet in enumerate(sheets, 1):
        rows = [(n, row) for n, row in sheet.rows if any(v not in (None, "") for v in row.values())]
        if not rows:
            continue
        if [norm(v) for v in _cells(rows[0][1])] != [_TITLE]:
            continue
        dates, shops = set(), set()
        for i, (_, row) in enumerate(rows[1:], 1):
            values = _cells(row)
            if len(values) == 2 and norm(values[0]) == "id магазина":
                shops.add(identifier(values[1]))
            elif len(values) == 2 and norm(values[0]) == "дата остатков":
                dates.add(_day(sheet, values[1]))
            else:
                break
        else:
            raise ReportError("Ozon: нет таблицы остатков.")
        if not store or shops != {store} or sheet.reviewed_shop not in (None, store):
            raise ReportError("Ozon: не подтверждён ID магазина.")
        if len(dates) != 1:
            raise ReportError(f"Ozon: лист {index} должен содержать одну дату остатков.")
        if not history and snapshot is not None and snapshot not in dates:
            raise ReportError("Ozon: нужна единая дата остатков на всех листах.")
        snapshot, = dates
        columns = {}
        for col, value in row.items():
            label = norm(value)
            if value in (None, ""):
                continue
            if label in columns or label not in _REQUIRED + _OPTIONAL + _INFO:
                raise ReportError("Ozon: неизвестная или повторная колонка остатков.")
            columns[label] = col
        if not set(_REQUIRED) <= columns.keys():
            raise ReportError("Ozon: нужны SKU, склад и доступное к продаже количество.")
        if not rows[i + 1:]:
            raise ReportError("Ozon: нет строк остатков.")
        for n, data in rows[i + 1:]:
            ref = f"Лист {index} · строка {n}"
            if any(k not in columns.values() and v not in (None, "") for k, v in data.items()):
                raise ReportError(f"Ozon, {ref}: данные вне таблицы.")
            sku = identifier(data.get(columns["sku"]))
            warehouse = identifier(data.get(columns["склад"]))
            if not re.fullmatch(r"[1-9][0-9]{0,19}", sku) or norm(warehouse) in {"итого", "всего", "все склады"}:
                raise ReportError(f"Ozon, {ref}: нужны SKU и отдельный склад.")
            stock = dict(sku=sku, warehouse=warehouse, date=snapshot,
                         available=_count(data.get(columns["доступно к продаже"]), ref),
                         reserved=_count(data.get(columns.get("в резерве")), ref, True),
                         incoming=_count(data.get(columns.get("в пути")), ref, True))
            key = snapshot, sku, norm(warehouse)
            prior = records.get(key)
            if prior is not None:
                if any(stock[k] != prior[k] for k in ("available", "reserved", "incoming")):
                    raise ReportError(f"Ozon, {ref}: разные остатки одного SKU на одном складе.")
                continue
            records[key] = dict(stock, ref=ref)
    if not records:
        return None
    return sorted(records.values(), key=lambda r: r["date"]) if history else list(records.values())

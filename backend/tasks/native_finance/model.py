from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal

from .xlsx import Cell, ReportError, Row, Sheet

_NUMBER = re.compile(r"[+-]?[0-9]{1,14}(?:[.,][0-9]{1,2})?\Z")
CENT = Decimal("0.01")
ZERO = Decimal("0.00")


@dataclass(frozen=True)
class Reconciliation:
    format: str
    metric: str
    total: Decimal
    rows: int
    excluded_rows: int = 0
    duplicate_rows: int = 0
    reported_total: Decimal | None = None
    external_store_id: str | None = None
    evidence: tuple[tuple[str, str, Decimal], ...] = ()
    scope: str | None = None
    evidence: tuple[tuple[str, str, Decimal], ...] = ()
    scope: str | None = None
    incomplete_payment_links: bool = False
    periods: tuple[str, ...] = ()
    statement_periods: tuple[tuple[str, str], ...] = ()
    # Declared weekly figures are preview-only, not independent ledger entries.
    statement_lines: tuple[dict, ...] = ()
    # Signed, non-additive-to-total subtotals for the display of this metric only.
    explanation_parts: tuple[tuple[str, Decimal], ...] = ()
    # Signed, non-additive-to-total subtotals for the display of this metric only.
    explanation_parts: tuple[tuple[str, Decimal], ...] = ()


def norm(cell: Cell) -> str:
    return " ".join(cell.casefold().replace("ё", "е").split()) if isinstance(cell, str) else ""


def headers(row: Row, required: tuple[str, ...]) -> dict[str, int] | None:
    names = {name: [i for i, v in row.items() if norm(v).rsplit("/", 1)[-1].strip() == norm(name)]
             for name in required}
    if not all(names.values()):
        return None
    if any(len(cols) != 1 for cols in names.values()):
        raise ReportError("В исходном отчёте повторяются обязательные колонки.")
    return {name: cols[0] for name, cols in names.items()}


def single_header(sheet: Sheet, required: tuple[str, ...]) -> tuple[int, dict[str, int]] | None:
    hits = [(i, m) for i, (_, row) in enumerate(sheet.rows[:40])
            if (m := headers(row, required)) is not None]
    if len(hits) > 1:
        raise ReportError("В листе несколько подходящих таблиц, итог не рассчитан.")
    return hits[0] if hits else None


def money(cell: Cell, *, blank: Decimal | None = None) -> Decimal:
    if cell is None or cell == "":
        if blank is not None:
            return blank
        raise ReportError("Не заполнена обязательная сумма в отчёте.")
    if isinstance(cell, str):
        clean = cell.replace("\u00a0", "").replace("\u202f", "").strip()
        if not _NUMBER.fullmatch(clean):
            raise ReportError("В денежной колонке есть значение, не выраженное в рублях и копейках.")
        cell = Decimal(clean.replace(",", "."))
    if not isinstance(cell, Decimal) or abs(cell) >= 10**14:
        raise ReportError("Сумма в отчёте выходит за допустимые пределы.")
    result = cell.quantize(CENT)
    if (result == 0 and cell != 0) or abs(cell - result) > Decimal("0.00000001"):
        raise ReportError("В отчёте есть денежное значение с дробной частью копейки.")
    return result if result else ZERO


def identifier(cell: Cell) -> str:
    if isinstance(cell, Decimal) and 0 <= cell < 10**15 and cell == cell.to_integral_value():
        return format(cell, ".0f")
    if isinstance(cell, str) and cell.strip() and len(cell.strip()) <= 128 and "\x00" not in cell:
        return cell.strip()
    raise ReportError("В отчёте отсутствует или некорректен обязательный идентификатор.")

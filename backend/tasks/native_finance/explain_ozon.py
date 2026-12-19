"""Offline comparison of the two Ozon realization views, with no I/O beyond the supplied bytes."""

from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal

from . import ozon
from .model import ZERO, Reconciliation, headers, identifier, money, norm
from .xlsx import ControlMismatch, ReportError, Sheet, read_xlsx

_MONTHLY = "ozon_monthly_realization"
_ORDER = ozon.ORDER_VIEW
_SOURCE = {_MONTHLY: "месячный отчёт о реализации", _ORDER: "позаказный отчёт о реализации"}
_EMPTY = (None, "")
_Pair = tuple[Decimal, Decimal]
_Triple = tuple[Decimal, Decimal, Decimal]


@dataclass(frozen=True)
class _View:
    period: str
    document: str
    items: dict[str, _Pair]


def _projection_conflict(period: str, forms) -> dict | None:
    """Compare shared SKUs of two admitted forms and cite the strongest difference."""
    monthly, _, monthly_rows = forms[_MONTHLY]
    orders, _, order_rows = forms[_ORDER]
    left, right = monthly.items, orders.items
    differences = [sku for sku in left.keys() & right.keys() if left[sku] != right[sku]]
    if not differences:
        return None
    first = min(differences, key=lambda sku: (-sum(abs(a-b) for a,b in zip(left[sku], right[sku], strict=True)), sku))
    refs = []
    for form, by_sku in ((_MONTHLY, monthly_rows), (_ORDER, order_rows)):
        product = by_sku.get(first)
        locators = []
        for index, (part, column) in enumerate((("Продажи", "Реализовано"), ("Возвраты", "Возвращено клиентом"))):
            if left[first][index] == right[first][index]:
                continue
            locator = product.sources.get(part) if product is not None else None
            locators.append(f"«{column}»" + (f": {locator}" if locator else ""))
        refs.append(f"Ozon · {period} · {_SOURCE[form]} · " + "; ".join(locators))
    return {
        "period": period,
        "action": "Начните с указанных строк: отдельно сверьте продажи и возвраты по одному товару в обеих формах Ozon.",
        "refs": refs,
    }


def _read(book: bytes, *, sheets=None) -> tuple[Sheet, Reconciliation, str, str] | None:
    matches = []
    amount_headers = {norm(ozon._SALES), norm(ozon._RETURNS)}
    for sheet in read_xlsx(book) if sheets is None else sheets:
        report = ozon.reconcile(sheet)
        if report is not None:
            matches.append((sheet, report))
        elif any(amount_headers <= set(map(norm, row.values())) for _, row in sheet.rows[:40]):
            raise ReportError("Не удалось разобрать распознанную форму реализации Ozon.")
    if not matches:
        return None  # Another valid XLSX form, not a realization table.
    if len(matches) != 1:
        raise ReportError("В каждом файле нужна одна исходная таблица реализации Ozon.")
    sheet, report = matches[0]
    if report.reported_total != report.total:
        raise ControlMismatch("Контрольный итог реализации Ozon не подтверждён.")
    document = [ref for basis, ref, amount in report.evidence
                if basis == ozon.DOCUMENT_BASIS and amount == report.total]
    if len(document) != 1 or report.scope is None:
        raise ReportError("Не подтверждены номер, дата или полный месяц отчёта Ozon.")
    return sheet, report, document[0], report.scope


def _select(books: list[bytes]) -> dict[str, _View]:
    """Select an optional monthly/order pair from a collection of XLSX originals."""
    if not isinstance(books, list) or not all(isinstance(book, bytes) for book in books):
        raise ValueError("Передайте исходные файлы XLSX в виде списка байтов.")
    by_form: dict[str, _View] = {}
    for book in dict.fromkeys(books):  # Exact copies do not constitute a second source.
        raw = _read(book)
        if raw is None:
            continue
        sheet, report, ref, period = raw
        if report.format in by_form:
            raise ReportError("Найдены разные файлы одной формы Ozon; нельзя выбрать единственный источник.")
        by_form[report.format] = _View(period, ref, _items(sheet, report))
    if _MONTHLY in by_form and _ORDER in by_form:
        monthly, orders = by_form[_MONTHLY], by_form[_ORDER]
        if (monthly.period, monthly.document) != (orders.period, orders.document):
            raise ReportError("Формы Ozon относятся к разным документам или периодам.")
    return by_form


def _missing(views: dict[str, _View]) -> str:
    return ", ".join(title for form, title in _SOURCE.items() if form not in views)


def _items(sheet: Sheet, report: Reconciliation) -> dict[str, _Pair]:
    # reconcile() already validates this layout, row signs, subtotals and the
    # printed control. Project only the numbered product rows from that table.
    locations = []
    for i, (row_no, top) in enumerate(sheet.rows[:39]):
        if i + 1 >= len(sheet.rows) or sheet.rows[i + 1][0] != row_no + 1:
            continue
        key = headers(top, (ozon._SKU, "Артикул", "Название товара"))
        amounts = headers(sheet.rows[i + 1][1], (ozon._SALES, ozon._RETURNS))
        if key and amounts:
            sales, returns = amounts[ozon._SALES], amounts[ozon._RETURNS]
            if (norm(top.get(sales)), norm(top.get(returns))) == ("реализовано", "возвращено клиентом"):
                locations.append((i + 2, key[ozon._SKU], sales, returns))
    if len(locations) != 1:
        raise ReportError("Не удалось выделить товарные строки реализации Ozon.")
    start, sku_col, sales_col, returns_col = locations[0]
    products: dict[str, _Pair] = defaultdict(lambda: (ZERO, ZERO))
    count = 0
    for _, row in sheet.rows[start:]:
        if row.get(1) in _EMPTY or row.get(sku_col) in _EMPTY:
            continue
        sku = identifier(row.get(sku_col))
        if not sku.isprintable() or "|" in sku:
            raise ReportError("В таблице реализации недопустимое значение SKU.")
        sales, returns = products[sku]
        products[sku] = (sales + money(row.get(sales_col), blank=ZERO),
                         returns + money(row.get(returns_col), blank=ZERO))
        count += 1
    sales, returns = _totals(products)
    if count != report.rows or {"sales": sales, "returns": -returns} != dict(report.explanation_parts):
        raise ControlMismatch("Разбивка по SKU не сошлась с проверенными продажами и возвратами.")
    return dict(products)


def _totals(items: dict[str, _Pair]) -> _Pair:
    return sum((s for s, _ in items.values()), ZERO), sum((r for _, r in items.values()), ZERO)


def _measures(values: _Pair) -> _Triple:
    sales, returns = values
    return sales, returns, sales - returns


def _rub(value: Decimal, *, signed: bool = False) -> str:
    return format(value or ZERO, "+.2f" if signed and value else ".2f").replace(".", ",")


def _deltas(m_items: dict[str, _Pair], o_items: dict[str, _Pair]) -> dict[str, _Triple]:
    deltas = {}
    for sku in m_items.keys() | o_items.keys():
        ms, mr = m_items.get(sku, (ZERO, ZERO))
        os, ore = o_items.get(sku, (ZERO, ZERO))
        deltas[sku] = _measures((ms - os, mr - ore))
    return deltas


def explain(books: list[bytes]) -> str:
    """Compare a proven Ozon pair selected from a collection of original XLSX files."""
    views = _select(books)
    if missing := _missing(views):
        raise ReportError(f"Не хватает исходных файлов Ozon для сравнения: {missing}.")
    monthly, orders = views[_MONTHLY], views[_ORDER]
    m_items, o_items = monthly.items, orders.items
    deltas = _deltas(m_items, o_items)
    changed = sorted(sku for sku, values in deltas.items()
                     if any(values) or sku not in m_items or sku not in o_items)
    output = [
        f"Ozon: сравнение реализаций за {monthly.period}",
        "Обе формы относятся к одному документу. Их суммы не складываются.",
        "Δ = месячная форма минус позаказная. Возвраты показаны положительной суммой; нетто = продажи − возвраты.",
        "Суммы в рублях. Плюсы и минусы рассчитаны по всем SKU до взаимной компенсации.",
        "",
        "Итоги | Месячная | Позаказная | Δ | Сумма положительных Δ по SKU | Сумма отрицательных Δ по SKU",
    ]
    for i, (label, a, b) in enumerate(zip(("Продажи", "Возвраты", "Нетто"),
                                          _measures(_totals(m_items)), _measures(_totals(o_items)))):
        positive = sum((values[i] for values in deltas.values() if values[i] > 0), ZERO)
        negative = sum((values[i] for values in deltas.values() if values[i] < 0), ZERO)
        output.append(f"{label} | {_rub(a)} | {_rub(b)} | {_rub(a - b, signed=True)} | "
                      f"{_rub(positive, signed=True)} | {_rub(negative, signed=True)}")

    output.extend(["", f"SKU всего: {len(deltas)}. С расхождениями: {len(changed)}."])
    if changed:
        def display(items: dict[str, _Pair], sku: str) -> str:
            return "; ".join(map(_rub, _measures(items[sku]))) if sku in items else "нет строки"

        output.extend([
            "В каждой тройке: продажи; возвраты; нетто. Нулевая Δ нетто не скрывает разницу валовых сумм.",
            "SKU | Месячная | Позаказная | Δ",
        ])
        for sku in changed:
            values = "; ".join(_rub(value, signed=True) for value in deltas[sku])
            output.append(f"{sku} | {display(m_items, sku)} | {display(o_items, sku)} | {values}")
        output.append("Сравнение показывает расхождения, но само по себе не устанавливает их причину.")
    else:
        output.append("Расхождений по SKU нет.")
    return "\n".join(output) + "\n"

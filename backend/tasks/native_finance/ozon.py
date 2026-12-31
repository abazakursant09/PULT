"""Original RUB reports. Ozon's public accrual-report, finance-management and
sales-report guides distinguish buyer-price revenue from loyalty, fees and payouts.
"""
import re
from calendar import monthrange
from datetime import date
from decimal import Decimal

from .model import ZERO, Reconciliation, headers, identifier, money, norm, single_header
from .xlsx import Cell, ControlMismatch, ReportError, Row, Sheet

_SKU = "SKU"
_SALES = "Реализовано на сумму, руб."
_RETURNS = "Возвращено на сумму, руб."
_TOTAL = "итого реализовано (за вычетом возвратов)"
_SIGNATURE_LABELS = {"организация", "м.п."}
_GOODS = "ozon_goods_net_realization"
DOCUMENT_BASIS = "ozon_realization_document"
ORDER_VIEW = "ozon_order_realization"
_DATE = r"(?:[0-9]{2}\.[0-9]{2}\.[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})"
_PERIOD = re.compile(rf"(?::\s*|\s+)(?:с\s+)?({_DATE})\s*(?:по|[-–—])\s*({_DATE})")
_DOCUMENT = re.compile(rf"отчет о реализации(?: товара)? №\s*([0-9]{{1,32}}) от ({_DATE})")

# Reference forms describe different events. Recognizing a layout is deliberately
# separate from reconcile(): there is no ledger metric, synthetic zero, or scope.
BUYOUT_DETAIL = "ozon_buyout_detail"
SERVICES_ACT = "ozon_services_act"
LOYALTY_DETAIL = "ozon_partner_loyalty_detail"
PREPAYMENTS = "ozon_prepayments"
B2B_PREPAYMENTS = "ozon_b2b_prepayments"
_REFERENCE_LAYOUTS = {
    BUYOUT_DETAIL: ("детализация по выкупленным товарам за период с ", (
        ("код товара продавца", "код товара ozon", "номер отправления", "отчет о выкупленных товарах", "реализовано"),
        ("номер", "дата", "цена реализации с ндс, руб.", "ставка ндс, %", "кол-во", "итого к начислению, руб."))),
    SERVICES_ACT: ("акт об оказанных услугах ", (
        ("№", "наименование работ, услуг", "сумма ндс (руб.)"),)),
    LOYALTY_DETAIL: ("расшифровка к отчету реализации ", (
        ("партнерская программа лояльности", "к начислению, руб.", "к возврату, руб.", "итого, руб."),)),
    PREPAYMENTS: ("отчет по предоплатам за ", (
        ("месяц получения предварительной оплаты за заказ", "сумма предварительной оплаты (с учетом ндс)",
         "месяц реализации", "сумма реализации", "месяц возвращения предварительной оплаты",
         "сумма возвращенной предварительной оплаты"),)),
    B2B_PREPAYMENTS: ("отчет по предоплатам от юридических лиц за ", (
        ("предоплата", "реализовано", "возвращено"),
        ("наименование покупателя", "номер заказа", "дата получения предварительной оплаты", "дата реализации",
         "дата возвращения предварительной оплаты", "возвращено на сумму, руб. (в том числе ндс)"))),
}


def classify_reference(sheet: Sheet) -> str | None:
    """Return a static reference-form code, not an amount or seller identification.

    A known title requires one matching header block in the same sheet. No
    filename, sheet name, private text, transaction value or period is returned.
    """
    top = [(n, [norm(v) for v in row.values() if isinstance(v, str)]) for n, row in sheet.rows[:40]]
    titles = [(form, n) for form, (title, _) in _REFERENCE_LAYOUTS.items()
              for n, cells in top for cell in cells if cell.startswith(title)]
    if not titles:
        return None
    blocks = []
    for form, (_, layout) in _REFERENCE_LAYOUTS.items():
        for i in range(len(top) - len(layout) + 1):
            if all(top[i+j][0] == top[i][0]+j and all(c in top[i+j][1] for c in required)
                   for j, required in enumerate(layout)):
                if any(top[i+j][1].count(c) != 1 for j, required in enumerate(layout) for c in required):
                    raise ReportError("В справочной форме Ozon неоднозначные колонки.")
                blocks.append((form, top[i][0]))
    if (len(titles) != 1 or len(blocks) != 1 or titles[0][0] != blocks[0][0]
            or titles[0][1] >= blocks[0][1]):
        raise ReportError("Заголовок и таблица справочной формы Ozon не подтверждены.")
    return titles[0][0]


def _day(text: str) -> date | None:
    if not re.fullmatch(_DATE, text):
        return None
    try:
        return date.fromisoformat("-".join(reversed(text.split("."))) if "." in text else text)
    except ValueError:
        return None


def _coverage(
    preamble: tuple[tuple[int, Row], ...], *, monthly: bool,
) -> tuple[str | None, tuple[date, date] | None]:
    """Only labelled report metadata, never file names, row dates or subscription IDs."""
    periods = []
    documents = set()
    unqualified = True
    title = "реализация товаров за период" if monthly else "отчет по начислениям за период"
    for _, row in preamble:
        line = " ".join(norm(row[k]) for k in sorted(row) if row[k] not in (None, ""))
        if line.startswith("фильтр"):
            unqualified = False
        if monthly and (m := _DOCUMENT.fullmatch(line)) and (issued := _day(m[2])):
            documents.add((m[1], issued))
        for label in (title, "отчетный период", "период отчета", "период"):
            if line == label or line.startswith((label + ":", label + " ")):
                dates = _PERIOD.fullmatch(line[len(label):])
                lo, hi = (_day(dates[1]), _day(dates[2])) if dates else (None, None)
                periods.append((lo, hi) if lo and hi and lo <= hi else None)
                break
        else:
            if not monthly and line not in {"", "отчет по начислениям", "по начислениям"}:
                # Unrecognised metadata may qualify the export (e.g. a service filter).
                unqualified = False
    if len(set(periods)) > 1 or len(documents) > 1:
        raise ReportError("В листе Ozon неоднозначно указан период или номер отчёта.")
    if periods and periods[0]:
        lo, hi = periods[0]
        whole_month = lo.day == 1 and hi == lo.replace(day=monthrange(lo.year, lo.month)[1])
        return lo.isoformat()[:7] if unqualified and whole_month else None, (lo, hi)
    # Ozon's public template says 31.04.2026. Neither its issue date nor document
    # number proves coverage; do not make a second persistence key for the same month.
    return None, None


_ID = "ID начисления"
_BOOKED = "Дата начисления"
_GROUP = "Группа услуг"
_KIND = "Тип начисления"
_FINAL = {"сумма итого, руб.", "сумма итого, руб", "сумма итого, ₽"}
_BUYER_PRICE = {("продажи", "выручка"), ("возвраты", "возврат выручки")}
_OTHER_GOODS_COMPONENTS = {"баллы за скидки", "возврат баллов за скидки", "программа лояльности",
                           "программы партнеров", "возврат по программе лояльности"}
_SERVICE_GROUPS = {"вознаграждение ozon", "услуги доставки", "услуги fbo", "услуги партнеров",
                   "продвижение и реклама", "другие услуги"}
_TOTAL_WORD = re.compile(r"^(?:итог|итого|всего|подытог|промежуточный итог|общий итог)\b")
_GRAND_TOTALS = {"итого", "всего", "общий итог", "итого по отчету", "итого по начислениям"}
_SETTLEMENT = {"выплаты", "банковская выплата", "к выплате", "сальдо на начало периода",
               "сальдо на конец периода", "перечислено на расчетный счет"}


def _booking_day(value: Cell) -> date | None:
    if isinstance(value, Decimal) and 1 <= value < 2958466:
        # read_xlsx doesn't expose the workbook's date system. Do not assign coverage.
        return None
    day = _day(norm(value))
    if day is None:
        raise ReportError("В строке начисления Ozon нет однозначной даты.")
    return day


def booking_dimensions(header: Row) -> tuple[int | None, ...]:
    """Optional source identifiers, independent of column order."""
    dimensions = []
    for names in ({"sku", "sku ozon"}, {"номер отправления", "отправление"},
                  {"тип идентификатора начисления", "тип id начисления"},
                  {"id кампании", "идентификатор кампании"}, {"номер заказа"},
                  {"id операции", "идентификатор операции"}):
        hits = [col for col, value in header.items() if norm(value) in names]
        if len(hits) > 1:
            raise ReportError("Неоднозначные идентификаторы начислений Ozon.")
        dimensions.append(hits[0] if hits else None)
    return tuple(dimensions)


def booking_key(row, cols, day, dimensions):
    # A shipment can carry several services. Neither an amount, quantity nor
    # display name proves a second operation when the identifiers coincide.
    def optional(col):
        value = row.get(col)
        return None if value in (None, "") else identifier(value)

    sku, shipment, ref_type, campaign, order, operation = dimensions
    return (day, norm(row.get(cols[_GROUP])), norm(row.get(cols[_KIND])),
            optional(cols[_ID]), optional(sku), optional(shipment),
            norm(row.get(ref_type)) or None, optional(campaign), optional(order), optional(operation))


def check_bookings(keys):
    """A split needs a differing identifier present on both rows.

    Compare projections by column presence, not all pairs of rows. Most reports
    have a single layout; at most seven identifier columns can be absent.
    """
    error = "Не удалось различить начисления Ozon. Проверьте повторяющиеся строки отчёта."
    layouts = {}
    for key in keys:
        mask = tuple(i for i, value in enumerate(key) if value is not None)
        group = layouts.setdefault(mask, set())
        if key in group:
            raise ReportError(error)
        group.add(key)
    for mask, group in layouts.items():
        for other, rows in layouts.items():
            if mask >= other:
                continue
            shared = sorted(set(mask).intersection(other))
            projected = {tuple(key[i] for i in shared) for key in group}
            if any(tuple(key[i] for i in shared) in projected for key in rows):
                raise ReportError(error)


def reconcile_accruals(sheet: Sheet) -> Reconciliation | None:
    hit = single_header(sheet, (_ID, _BOOKED, _GROUP, _KIND))
    if hit is None:
        return None
    start, cols = hit
    final_cols = [k for k, v in sheet.rows[start][1].items() if norm(v) in _FINAL]
    if len(final_cols) != 1:
        raise ReportError("В отчёте Ozon нужна одна колонка итоговой суммы начисления в рублях.")
    final = final_cols[0]
    scope, period = _coverage(sheet.rows[:start], monthly=False)
    comparable = True
    total = goods = ZERO
    parts = {}
    counted = 0
    reported = None
    saw_goods = False
    for _, row in sheet.rows[start + 1:]:
        populated = {k for k, v in row.items() if v not in (None, "")}
        if not populated:
            continue
        if reported is not None:
            raise ReportError("В отчёте Ozon есть строки после общего итога начислений.")
        group, kind = (norm(row.get(cols[k])) for k in (_GROUP, _KIND))
        label_cols = populated - {final}
        # A footer label may be in an otherwise unrelated column after a reorder.
        # In a detail row, an item named «Итого» is not a footer.
        candidates = label_cols if len(label_cols) == 1 else (cols[_ID], cols[_GROUP], cols[_KIND])
        markers = [k for k in candidates if _TOTAL_WORD.match(norm(row.get(k)))]
        if markers:
            if (len(markers) != 1 or norm(row[markers[0]]).rstrip(":") not in _GRAND_TOTALS
                    or populated != {markers[0], final} or not counted):
                raise ReportError("Неоднозначная итоговая строка в начислениях Ozon.")
            reported = money(row[final])
            continue
        if not group or not kind or "\x00" in group + kind:
            raise ReportError("В строке начисления Ozon не указана группа или тип.")
        if group in _SETTLEMENT or kind in _SETTLEMENT:
            raise ReportError("В таблице Ozon смешаны начисления, выплаты или остатки.")
        ref = row.get(cols[_ID])
        if ref not in (None, "") or group not in _SERVICE_GROUPS:
            identifier(ref)  # A dated service booking need not refer to an order or item.
        booked = row.get(cols[_BOOKED])
        if isinstance(booked, Decimal) and sheet.date_epoch is not None:
            booked = sheet.source_date(booked)
        day = _booking_day(booked)
        if day is None:
            scope = None
        elif period and not period[0] <= day <= period[1]:
            raise ReportError("Дата начисления Ozon вне указанного периода отчёта.")
        amount = money(row.get(final))
        # One shipment can have several even identical bookings; its ID is not a line key.
        total += amount
        counted += 1
        code = ("sales" if (group, kind) == ("продажи", "выручка") else
                "returns" if (group, kind) == ("возвраты", "возврат выручки") else "other_bookings")
        parts[code] = parts.get(code, ZERO) + amount
        if (group, kind) in _BUYER_PRICE:
            if (group == "продажи" and amount < 0) or (group == "возвраты" and amount > 0):
                raise ReportError("Знак выручки или её возврата не соответствует типу начисления Ozon.")
            saw_goods = True
            goods += amount
        else:
            # A signed booking is still known, but its effect on the goods-only basis isn't.
            other_component = group in {"продажи", "возвраты"} and kind in _OTHER_GOODS_COMPONENTS
            if kind in {"выручка", "возврат выручки"} or not (other_component or group in _SERVICE_GROUPS):
                comparable = False
    if not counted:
        raise ReportError("В отчёте Ozon нет строк начислений.")
    evidence = ((_GOODS, scope, goods),) if scope and comparable and saw_goods and reported in (None, total) else ()
    return Reconciliation("ozon_accruals", "ozon_net_accruals", total, counted,
                          reported_total=reported, scope=scope, evidence=evidence,
                          explanation_parts=tuple(parts.items()))


def reconcile(sheet: Sheet, *, operations: list | None = None) -> Reconciliation | None:
    hits = []
    for i, (_, top) in enumerate(sheet.rows[:39]):
        if i + 1 == len(sheet.rows):
            break
        next_number, bottom = sheet.rows[i + 1]
        if next_number != sheet.rows[i][0] + 1:
            continue
        sku = headers(top, (_SKU, "Артикул", "Название товара"))
        amounts = headers(bottom, (_SALES, _RETURNS))
        if sku and amounts and norm(top.get(amounts[_SALES])) == "реализовано" \
                and norm(top.get(amounts[_RETURNS])) == "возвращено клиентом":
            hits.append((i + 1, sku, amounts[_SALES], amounts[_RETURNS]))
    if not hits:
        return None
    if len(hits) != 1:
        raise ReportError("В листе Ozon несколько таблиц реализации.")
    start, items, sale, refund = hits[0]
    sku = items[_SKU]
    preamble = sheet.rows[:start - 1]
    scope, _ = _coverage(preamble, monthly=True)
    top, bottom = sheet.rows[start - 1][1], sheet.rows[start][1]
    shipment = [k for k, v in top.items() if norm(v) == "отправление"]
    if shipment and (len(shipment) != 1 or norm(bottom.get(shipment[0])) != "номер"
                     or norm(bottom.get(shipment[0] + 1)) != "дата"):
        raise ReportError("Неоднозначные колонки отправления в реализации Ozon.")
    document = next((m for _, r in preamble
                     if (m := _DOCUMENT.fullmatch(" ".join(norm(r[k]) for k in sorted(r)
                                                          if r[k] not in (None, ""))))), None)
    sales_total, returns_total, reported = ZERO, ZERO, None
    counted = 0
    footer = False
    control_seen = False
    operation_rows = []
    for offset, (row_number, row) in enumerate(sheet.rows[start + 1:]):
        if offset == 0 and row.get(1) in (None, "") and all(
            row.get(col) in (str(col - 1), Decimal(col - 1)) for col in (sku, sale, refund)
        ):
            continue  # Official template's column numbering row, not a SKU.
        markers = [col for col, cell in row.items() if norm(cell).startswith(_TOTAL)]
        if markers:
            if (len(markers) != 1 or control_seen or not counted or not footer
                    or norm(row[markers[0]]).rstrip(":") not in {_TOTAL, _TOTAL + " (руб.)"}):
                raise ReportError("Не удалось однозначно определить контрольный итог Ozon.")
            control_seen = True
            value = row.get(markers[0] + 1)
            if value not in (None, "", "\x00"):
                reported = money(value)
            continue
        if row.get(sku) not in (None, "") and row.get(1) not in (None, ""):
            if footer:
                raise ReportError("В отчёте Ozon после итоговой строки снова начались операции.")
            identifier(row[sku])
            if row.get(sale) in (None, "") and row.get(refund) in (None, ""):
                raise ReportError("В строке реализации Ozon нет ни продажи, ни возврата.")
            sales = money(row.get(sale), blank=ZERO)
            returns = money(row.get(refund), blank=ZERO)
            if sales < 0 or returns < 0:
                raise ReportError("В отчёте Ozon есть корректировка неизвестного формата.")
            sales_total += sales
            returns_total += returns
            counted += 1
            if operations is not None:
                operation_rows.append((row_number, identifier(row[sku]), sales, returns, row))
        elif row.get(sale) not in (None, "") or row.get(refund) not in (None, ""):
            # Some originals end with the two organisation names above two seals.
            # Only recognise that exact trailing block, never arbitrary text/amounts.
            sign_cols = {items["Название товара"], refund}
            if control_seen and start + 1 + offset == len(sheet.rows) - 2 and (
                {k for k,v in row.items() if v not in (None, "")} == sign_cols
                and all(isinstance(row[k], str) and any(c.isalpha() for c in row[k]) for k in sign_cols)
                and {k: norm(v) for k,v in sheet.rows[-1][1].items() if v not in (None, "")}
                == dict.fromkeys(sign_cols, "м.п.")
            ):
                continue
            if control_seen and row.get(sku) in (None, "") and row.get(1) in (None, "") and all(
                row.get(col) in (None, "") or norm(row.get(col)) in _SIGNATURE_LABELS
                for col in (sale, refund)
            ):
                continue  # Labels in the signature block of the public Ozon template.
            if not counted or footer or any(row.get(k) not in (None, "") for k in (1, *items.values())):
                raise ReportError("Невозможно сопоставить денежную строку с товаром Ozon.")
            # A row without SKU is not automatically a totals row.
            if (money(row.get(sale), blank=ZERO), money(row.get(refund), blank=ZERO)) != (sales_total, returns_total):
                raise ControlMismatch("Промежуточный итог Ozon не совпадает с денежными строками.")
            footer = True
        elif not control_seen and any(row.get(k) not in (None, "") for k in (1, *items.values())):
            raise ReportError("В строке товара Ozon отсутствуют реквизиты или суммы реализации.")
    if not counted or not control_seen:
        raise ReportError("В отчёте Ozon нет строк реализации или контрольного раздела.")
    total = sales_total - returns_total
    evidence = ((_GOODS, scope, total),) if scope is not None and reported == total else ()
    if evidence and document and _day(document[2]):
        evidence += ((DOCUMENT_BASIS, f"{scope}:{document[1]}:{_day(document[2])}", total),)
    if operations is not None:
        operations.extend(operation_rows)
    return Reconciliation(ORDER_VIEW if shipment else "ozon_monthly_realization", _GOODS, total, counted,
                          reported_total=reported, scope=scope, evidence=evidence,
                          explanation_parts=(("sales", sales_total), ("returns", -returns_total if returns_total else ZERO)))

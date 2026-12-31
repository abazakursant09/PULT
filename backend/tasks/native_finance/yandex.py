"""Russian XLSX column definitions (documentation only; no marketplace client):
https://yandex.ru/dev/market/partner-api/doc/ru/reference/reports/generateUnitedOrdersReport
https://yandex.ru/dev/market/partner-api/doc/ru/reference/reports/generateUnitedNettingReport
https://yandex.ru/dev/market/partner-api/doc/ru/reference/reports/generateUnitedMarketplaceServicesReport
https://yandex.ru/support/marketplace/ru/accounting/transactions
"""
import json
import re
from calendar import monthrange
from dataclasses import dataclass, field, replace
from datetime import datetime
from decimal import Decimal

from .model import ZERO, Reconciliation, identifier, money, norm, single_header
from .period import declarations
from .xlsx import ControlMismatch, ReportError, Row, Sheet

_ID = "ID транзакции"
_STORE = "ID магазинов"
_AMOUNT = "Сумма транзакции"
_TYPE = "Тип транзакции"
_DATE = "Дата транзакции"
_ORDER = "Номер заказа"
_SHIP = "Номер заказа или отгрузки"
_SKU = "Ваш SKU"
_PRICE = "Цена продажи (за шт.)"
_UNITS = "Передано в доставку"
_BUYER = "Платёж покупателя"
_BANK = "Номер платежного поручения"
_BANK_DATE = "Дата платежного поручения"
_SOURCE = "Источник транзакции"
_SERVICE = "Услуга"
_ACT = "Дата формирования акта"
_COST = "Стоимость услуги"
_STORAGE = "Стоимость платного хранения"
_SERVICE_DAY = "Дата оказания услуги"
_SERVICE_TIME = "Дата и время оказания услуги"
_BLANK = (None, "")
_BUSINESS = "Информация о бизнесе"
_ITEMS = "Информация о заказах"
_PAYMENTS = "Информация о платежах"
_SERVICES = "Информация об услуге"
_TOTALS = {"итого", "всего"}
_AMBIGUOUS = "Неоднозначная структура финансового отчёта Маркета."
_DAY = r"(?:[0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{2}\.[0-9]{2}\.[0-9]{4})"
_PERIOD_LABEL = r"(?:период отчета|отчетный период)"
_DATE_BASIS = r"(?: (по дате [а-я ]+?))?\s*:?\s*"
_PERIOD = re.compile(rf"{_PERIOD_LABEL}{_DATE_BASIS}(?:с )?"
                     rf"({_DAY})\s*(?:по|[-–—])\s*({_DAY})")
_MONTH = re.compile(rf"(?:календарный )?месяц отчета{_DATE_BASIS}([0-9]{{4}}-[0-9]{{2}})")
_META_PREFIXES = ("период отчета", "отчетный период", "календарный месяц отчета", "месяц отчета",
                  "тип отчета", "по дате ", "фильтр", "без фильтров")
_BASES = {"ym_services": {"по дате начисления услуги", "по дате оказания услуги"},
          "ym_netting": {"по дате транзакции"}}
_TITLES = {"ym_services": {"отчет по стоимости услуг", "стоимость услуг"},
           "ym_netting": {"отчет о платежах", "о платежах за период"}}


def _day(value, *, with_time=False):
    """Parse an explicit calendar date; do not infer a timezone or an epoch."""
    if not isinstance(value, str):
        return None
    raw = value.strip()
    suffix = r"(?:[ T][0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\.[0-9]{1,6})?)?)?" if with_time else ""
    if not re.fullmatch(_DAY + suffix, raw):
        return None
    raw = re.sub(r"^(\d{2})\.(\d{2})\.(\d{4})", r"\3-\2-\1", raw)
    try:
        return datetime.fromisoformat(raw).date()
    except ValueError:
        return None


def _source_date(sheet, value):
    # Older readers have no epoch. Only the shared reader may interpret a
    # numeric date; a bare Sheet or an unavailable conversion is never proof.
    convert = getattr(sheet, "source_date", None)
    if convert is not None:
        return convert(value)
    return value if isinstance(value, str) else None


def _metadata_line(row):
    return norm(" ".join(str(v) for _, v in sorted(row.items()) if v not in _BLANK))


@dataclass
class _Coverage:
    # Positive proof from report-wide metadata plus independent checks of every
    # contributing row. Never derive the requested period from the data itself.
    sections: list[list[str]] = field(default_factory=list)
    months: set[str | None] = field(default_factory=set)

    def preamble(self, sheet, start):
        upper = _upper(sheet, start)
        lines = [_metadata_line(row) for _, row in sheet.rows[:start - bool(upper)]]
        # A filter annotation on a header tier is not a report declaration.
        # Don't silently strip that annotation when skipping the group headers.
        if any(norm(v).startswith(_META_PREFIXES)
               for tier in (upper, sheet.rows[start][1]) for v in tier.values()):
            lines.append("?")
        self.sections.append(lines)

    def observe(self, day):
        self.months.add(day.isoformat()[:7] if day is not None else None)

    def scope(self, form):
        marked, complete = set(), False
        for section in self.sections:
            facts = self._declaration(section, form)
            if facts is None:
                return None
            months, explicit = facts
            marked.update(months)
            complete |= explicit
        if complete and len(marked) == 1 and self.months == marked:
            return next(iter(marked))
        return None

    @staticmethod
    def _declaration(lines, form):
        marked = set()
        clear = basis = False
        for line in lines:
            if not line or line in _TITLES[form]:
                continue
            if line == "без фильтров" or re.fullmatch(r"фильтры\s*:?\s*(?:нет|не применены|отсутствуют)", line):
                clear = True
            elif re.sub(r"^тип отчета\s*:?\s+", "", line) in _BASES[form]:
                basis = True
            elif (span := _PERIOD.fullmatch(line)) or (month := _MONTH.fullmatch(line)):
                declared = (span or month)[1]
                if declared:
                    if declared not in _BASES[form]:
                        return None
                    basis = True
                first = _day(span[2] if span else month[2] + "-01")
                if not first:
                    return None
                if span and (first.day != 1 or _day(span[3]) != first.replace(
                        day=monthrange(first.year, first.month)[1])):
                    return None
                marked.add(first.isoformat()[:7])
            else:
                # Even an unknown metadata line might describe a filter or a
                # different basis. Ignoring it could mint a false persistence key.
                return None
        # Never assemble a declaration from three incomplete sheets.
        return marked, clear and basis and len(marked) == 1


def _metadata_sheet(sheet):
    # Only small, recognizably declarative covers; do not hide unparsed data tabs.
    if len(sheet.rows) > 40:
        return False
    titles = _TITLES["ym_services"] | _TITLES["ym_netting"]
    return all(line in titles or line.startswith(_META_PREFIXES)
               for _, row in sheet.rows if (line := _metadata_line(row)))


def _column(row, *names):
    leaves = {norm(n) for n in names}
    hits = [c for c, value in row.items() if norm(value).rsplit("/", 1)[-1].strip() in leaves]
    if len(hits) > 1:
        raise ReportError(_AMBIGUOUS)
    return hits[0] if hits else None


def _upper(sheet, start):
    number, header = sheet.rows[start]
    if start and sheet.rows[start - 1][0] == number - 1:
        upper = sheet.rows[start - 1][1]
        if norm(_BUSINESS) in map(norm, upper.values()):
            return upper
    return {}


def _group(header, upper, col):
    parent, sep, _ = norm(header.get(col)).rpartition("/")
    if sep:
        return parent.strip()
    return norm(upper.get(max((c for c in upper if c <= col and upper[c] not in _BLANK), default=0)))


def _check_group(header, upper, col, *groups):
    if col is not None:
        allowed = set(map(norm, groups))
        for parent in (_group(header, upper, col), _group({}, upper, col)):
            if parent and parent not in allowed:
                raise ReportError(_AMBIGUOUS)


_BUYER_FIELDS = {norm(n) for n in (_BANK, _BANK_DATE, "Сумма платежа", "Идентификатор платежа",
                                   "Дата реестра платежей")}


def _unlinked_order_payment(row, buyer_fields):
    """Diagnostic only: a broken buyer block can show intent but cannot supply evidence."""
    has_reference = has_zero = False
    for col, field_name in buyer_fields:
        value = row.get(col)
        if value in _BLANK:
            continue
        if field_name != "сумма платежа":
            has_reference = True
            continue
        try:
            if money(value) != ZERO:
                return True
        except ReportError:
            return True  # unresolved buyer amount; don't alter the goods reconciliation
        has_zero = True
    return has_reference and not has_zero


def _buyer_columns(header, upper):
    """All three fields must belong to one coherent, unambiguous buyer block."""
    buyer = norm(_BUYER)
    needed = tuple(map(norm, (_BANK, _BANK_DATE, "Сумма платежа")))
    starts = [c for c, value in upper.items() if norm(value) == buyer]
    missing = (None, None, None, None)
    if len(starts) > 1:
        return missing
    columns = {}
    if starts:
        first = starts[0]
        end = min((c for c in upper if c > first and upper[c] not in _BLANK), default=max(header) + 1)
        if any(norm(v).startswith(buyer + "/") for c, v in header.items() if not first <= c < end):
            return missing
        block = ((c, norm(header.get(c))) for c in range(first, end))
    else:
        if upper:  # Parent row and explicit paths disagree about the buyer block.
            return missing
        block = ((c, norm(v)) for c, v in header.items() if norm(v).startswith(buyer + "/"))
    for c, path in block:
        group, sep, leaf = path.rpartition("/")
        if (sep and group != buyer) or leaf not in _BUYER_FIELDS or leaf in columns:
            return missing
        columns[leaf] = c
    if not all(key in columns for key in needed):
        return missing
    return tuple(columns[key] for key in needed) + (columns.get("идентификатор платежа"),)


def _store_id(value):
    result = identifier(value)
    if not re.fullmatch(r"[1-9][0-9]{0,14}", result):
        raise ReportError("В отчёте Маркета нужен идентификатор одного магазина.")
    return result


def _one_store(stores):
    if len(stores) != 1:
        raise ReportError("Для сверки магазина скачайте в Маркете отчёт с фильтром по этому магазину.")
    return next(iter(stores))


def _positive_id(value):
    if isinstance(value, Decimal) and 0 < value < 10**15 and value == value.to_integral_value():
        return format(value, ".0f")
    if isinstance(value, str) and re.fullmatch(r"[1-9][0-9]{0,14}", value):
        return value
    return None


def _single_event_id(value):
    # Opaque single token. A placeholder or a list of IDs cannot establish
    # one source event. The two forms' event IDs are not cross-report keys.
    if isinstance(value, Decimal):
        return _positive_id(value) is not None
    return (isinstance(value, str) and value.casefold() not in {"0", "na", "none", "null", "nan", "unknown"}
            and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}", value) is not None)


def _payment_key(sheet, order, sku, bank, bank_date):
    day = _day(_source_date(sheet, bank_date))
    if (not isinstance(sku, str) or not sku or len(sku) > 128 or sku != sku.strip()
            or not sku.isprintable() or norm(sku) in {"-", "—", "–", "н/д", "нет", "n/a"}):
        sku = None
    return _positive_id(order), sku, _positive_id(bank), day.isoformat() if day else None


def _evidence(refs, vetoes):
    # At most 16 masks for the four fields (including an entirely unknown key).
    # Never assume TRANSACTION_ID and BUYER_PAYMENT_ID share a namespace.
    return tuple(("ym_buyer_payment_item", json.dumps(key, ensure_ascii=False, separators=(",", ":")), value)
                 for key, value in refs.items()
                 if all(tuple(key[i] for i in mask) not in blocked for mask, blocked in vetoes.items()))


def _veto(vetoes, key):
    mask = tuple(i for i, value in enumerate(key) if value is not None)
    vetoes.setdefault(mask, set()).add(tuple(key[i] for i in mask))


_OTHER_SOURCES = {
    "компенсация за скидку", "компенсация за оплату бонусами спасибо",
    "компенсация за оплату бонусами яндекс плюса", "возврат платежа покупателя",
    "возврат компенсации за скидку", "возврат компенсации за оплату бонусами спасибо",
    "возврат компенсации за оплату бонусами яндекс плюса", "оплата услуг маркета",
    "компенсация расходов покупателя при возврате брака",
}
_REFUND_SOURCES = {source for source in _OTHER_SOURCES if source.startswith("возврат ")}


def reconcile(sheet: Sheet) -> Reconciliation | None:
    coverage = _Coverage()
    report = _payments(sheet, coverage)
    return replace(report, scope=coverage.scope(report.format)) if report else None


def _payments(sheet, coverage):
    hit = single_header(sheet, (_ID, _STORE, _AMOUNT, _TYPE, _DATE))
    if hit is None:
        return None
    start, cols = hit
    coverage.preamble(sheet, start)
    header, upper = sheet.rows[start][1], _upper(sheet, start)
    source, order, sku, bank, bank_date = (
        _column(header, name) for name in (_SOURCE, _SHIP, _SKU, _BANK, _BANK_DATE))
    for key, c in cols.items():
        _check_group(header, upper, c, _BUSINESS if key == _STORE else _PAYMENTS)
    for c in (source, order, sku, bank, bank_date):
        _check_group(header, upper, c, _PAYMENTS)
    total, control = ZERO, None
    # Mutually exclusive signed components of this statement, never extra facts to book.
    components = dict.fromkeys(("ym_transaction_accruals", "ym_transaction_refunds",
                                "ym_transaction_withholdings"), ZERO)
    seen = {}
    refs, vetoes = {}, {}
    stores = set()
    duplicates = buyer_rows = 0
    for _, row in sheet.rows[start + 1:]:
        if all(v in _BLANK for v in row.values()):
            continue
        if control is not None:
            raise ReportError("После итога платежей Маркета есть дополнительные строки.")
        control = _subtotal(row, cols[_AMOUNT])
        if control is not None:
            if control != total:
                raise ControlMismatch("Контрольное сальдо транзакций Маркета не совпало с детализацией.")
            continue
        transaction = identifier(row.get(cols[_ID]))
        store = _store_id(row.get(cols[_STORE]))
        raw_date = row.get(cols[_DATE])
        transaction_day = _day(_source_date(sheet, raw_date), with_time=True)
        coverage.observe(transaction_day)
        kind = norm(row.get(cols[_TYPE]))
        value = money(row.get(cols[_AMOUNT]))
        origin = norm(row.get(source))
        if kind == "начисление" and value >= 0:
            if origin in _REFUND_SOURCES:
                raise ReportError("Начисление с источником возврата требует отдельной сверки.")
            signed = value
            component = "ym_transaction_accruals"
        elif kind in {"удержание", "возврат"}:
            signed = -abs(value)
            component = ("ym_transaction_refunds" if kind == "возврат" or origin in _REFUND_SOURCES
                         else "ym_transaction_withholdings")
        else:
            raise ReportError("В отчёте Маркета обнаружен неподдерживаемый тип транзакции.")
        line = tuple(row.get(col) for col in (order, sku, bank, bank_date))
        fingerprint = (raw_date, kind, value, store, origin, line)
        stores.add(store)
        if transaction in seen:
            if seen[transaction] != fingerprint:
                raise ReportError("Одна транзакция Маркета имеет разные значения.")
            duplicates += 1
            continue
        seen[transaction] = fingerprint
        total += signed
        components[component] += signed
        intended = origin == norm(_BUYER) and kind == "начисление" and value > ZERO
        if intended:
            buyer_rows += 1
        if origin not in _OTHER_SOURCES:
            key = _payment_key(sheet, *line)
            if (intended and _single_event_id(row.get(cols[_ID])) and
                    transaction_day and None not in key and key not in refs):
                refs[key] = value  # only the original, positive transaction amount
            else:
                _veto(vetoes, key)
    if not seen:
        raise ReportError("В отчёте Маркета нет транзакций для сверки.")
    evidence = _evidence(refs, vetoes)
    return Reconciliation("ym_netting", "ym_transactions_net", total, len(seen),
                          duplicate_rows=duplicates, external_store_id=_one_store(stores),
                          evidence=evidence, reported_total=control,
                          statement_lines=tuple({"code": code, "amount": format(value, ".2f")}
                                                for code, value in components.items()),
                          incomplete_payment_links=buyer_rows > len(evidence))


def reconcile_orders(sheet: Sheet) -> Reconciliation | None:
    hit = single_header(sheet, (_STORE, _ORDER, _SKU, _PRICE, _UNITS))
    if hit is None:
        return None
    start, cols = hit
    header, upper = sheet.rows[start][1], _upper(sheet, start)
    for key, c in cols.items():
        _check_group(header, upper, c, _BUSINESS if key == _STORE else _ITEMS)
    bank, day, amount, payment_id = _buyer_columns(header, upper)
    buyer_fields = [(c, leaf) for c, v in header.items() if _group(header, upper, c) == norm(_BUYER)
                    and (leaf := norm(v).rsplit("/", 1)[-1].strip()) in _BUYER_FIELDS]
    incomplete = False
    total, items, stores, refs, vetoes = ZERO, set(), set(), {}, {}
    payment_claims = {}
    for _, row in sheet.rows[start + 1:]:
        if all(v in _BLANK for v in row.values()):
            continue
        store = _store_id(row.get(cols[_STORE]))
        stores.add(store)
        order, sku = (identifier(row.get(cols[key])) for key in (_ORDER, _SKU))
        # A repeated item might be a split line or a repeated snapshot, not an operation ID.
        if (order, sku) in items:
            raise ReportError("В отчёте Маркета нельзя однозначно разделить строки товара в заказе.")
        items.add((order, sku))
        price = money(row.get(cols[_PRICE]))
        units = identifier(row.get(cols[_UNITS]))
        if price < 0 or not re.fullmatch(r"[0-9]{1,9}", units):
            raise ReportError("Некорректная цена или количество переданных в доставку товаров Маркета.")
        total += money(price * int(units))
        key = _payment_key(sheet, row.get(cols[_ORDER]), row.get(cols[_SKU]), row.get(bank), row.get(day))
        if (None not in key and row.get(amount) not in _BLANK
                and (payment_id is None or _single_event_id(row.get(payment_id)))):
            paid = money(row[amount])
            if paid < 0:
                raise ReportError("У платежа покупателя в отчёте по заказам неожиданный знак.")
            claims_payment = paid > ZERO
            if claims_payment:
                refs[key] = paid
        else:
            claims_payment = _unlinked_order_payment(row, buyer_fields)
            incomplete |= claims_payment
            if any(row.get(c) not in _BLANK for c in (bank, day, amount)):
                _veto(vetoes, key)
        event = row.get(payment_id)
        if claims_payment and _single_event_id(event):
            # A shared buyer event cannot prove its allocation to multiple items.
            # Use this ID only to veto, never to join it to a transaction ID.
            token = identifier(event)
            if token in payment_claims:
                _veto(vetoes, payment_claims[token])
                _veto(vetoes, key)
            else:
                payment_claims[token] = key
    if not items:
        raise ReportError("В отчёте Маркета нет товарных строк.")
    evidence = _evidence(refs, vetoes)
    return Reconciliation("ym_orders", "ym_orders_amount", total, len(items),
                          external_store_id=_one_store(stores), evidence=evidence,
                          incomplete_payment_links=incomplete or len(refs) > len(evidence),
                          periods=declarations(_metadata_line(r) for _, r in sheet.rows[:start]))


# Some service tabs do not have a service-name cell. Use distinctive published
# business fields, not worksheet positions or equality of monetary amounts.
_UNNAMED = (
    ("Приёмка поставки", ("Номер поставки на Маркете", "Этап")),
    ("Приём излишков на складе", ("Номер поставки на Маркете", "Тип начисления")),
    ("Приём платежа", ("Покупатель заплатил", "Единица измерения", "Тип записи")),
    ("Перевод платежа", ("Покупатель заплатил", "Сумма досрочной выплаты")),
    ("Хранение невыкупов и возвратов", ("Возврат или невыкуп", "Номер возврата")),
    ("Платное хранение до 31.05.22", ("Ваш SKU", "SKU на Яндексе")),
    ("Платное хранение с 01.06.22", (_STORAGE, "Ваш SKU", "Оборачиваемость, дни")),
    ("Платное хранение с 01.09.26", (_STORAGE, "Ваш SKU", "ID сущности", "Тип сущности")),
)


def _performed_date(sheet, value):
    value = _source_date(sheet, value)
    if value in _BLANK:
        return None
    raw = value.strip() if isinstance(value, str) else ""
    raw = re.sub(r"^(\d{2})\.(\d{2})\.(\d{4})(?=$|[ T])", r"\3-\2-\1", raw)
    try:
        datetime.fromisoformat(raw)
    except ValueError:
        raise ReportError("Не распознана дата оказания услуги Маркета.") from None
    return _day(value, with_time=True)


def _subtotal(row: Row, cost: int):
    rest = [v for col, v in row.items() if col != cost and v not in _BLANK]
    if len(rest) == 1 and norm(rest[0]) in _TOTALS:
        return money(row.get(cost))
    return None


def _service_part(sheet, coverage, *, amounts=None, signed_lines=None):
    hit = single_header(sheet, (_STORE, _ACT))
    if hit is None:
        return None
    start, cols = hit
    coverage.preamble(sheet, start)
    header, upper = sheet.rows[start][1], _upper(sheet, start)
    # On placement and commission tabs final cost is a top-level field,
    # sometimes beside grouped fields rather than in the lower header row.
    header = {**{c: v for c, v in upper.items() if norm(v) == norm(_COST) and header.get(c) in _BLANK},
              **{c: v for c, v in header.items() if v not in _BLANK}}
    cost = _column(header, _COST, _STORAGE)
    performed = _column(header, _SERVICE_DAY, _SERVICE_TIME)
    if cost is None:
        raise ReportError("В детализации услуг Маркета нет конечной стоимости услуги.")
    name = _column(header, _SERVICE, "Название услуги")
    # A missing performance date is not a period. If the date column is
    # absent, require a separate detail signature, never just name and total.
    tariffs = [c for key in ("Тариф", "Тариф за шт.", "Тариф в месяц") if (c := _column(header, key))]
    if performed is None and (name is None or not tariffs):
        raise ReportError("Не удалось отличить строки услуг Маркета от итоговой таблицы.")
    _check_group(header, upper, cols[_STORE], _BUSINESS)
    for c in (performed, name, cols[_ACT]):
        _check_group(header, upper, c, _SERVICES)
    _check_group(header, upper, cost, _SERVICES, _COST)
    family = None
    if name is None:
        matches = [label for label, fields in _UNNAMED if all(_column(header, key) for key in fields)]
        if len(matches) != 1:
            raise ReportError("Не удалось определить вид услуг в детализации Маркета.")
        family = matches[0]
    total, count, stores, labels, control = ZERO, 0, set(), set(), None
    for line, row in sheet.rows[start + 1:]:
        if all(v in _BLANK for v in row.values()):
            continue
        if control is not None:
            raise ReportError("После итога услуг Маркета есть дополнительные строки.")
        control = _subtotal(row, cost)
        if control is not None:
            if control != total:
                raise ControlMismatch("Контрольный итог услуг Маркета не совпал с детализацией.")
            continue
        stores.add(_store_id(row.get(cols[_STORE])))
        if row.get(performed) in _BLANK and row.get(cols[_ACT]) in _BLANK and not any(
                row.get(c) not in _BLANK for c in tariffs):
            raise ReportError("В строке услуг Маркета недостаточно признаков детализации.")
        coverage.observe(_performed_date(sheet, row.get(performed)))
        label = norm(family if family is not None else identifier(row.get(name)))
        if label in _TOTALS:
            raise ReportError("Итоговая строка Маркета смешана с детализацией услуг.")
        labels.add(label)
        value = money(row.get(cost))  # signed final cost, never rate × quantity or amount before discounts
        total += value
        if amounts is not None:
            amounts[label] = amounts.get(label, ZERO) + value
        if signed_lines is not None:
            signed_lines.setdefault(label, []).append((line, value))
        count += 1
    return total, count, stores, labels, control


def reconcile_services(sheet: Sheet) -> Reconciliation | None:
    coverage = _Coverage()
    part = _service_part(sheet, coverage)
    if part is None:
        return None
    total, count, stores, _, control = part
    if not count:
        raise ReportError("В отчёте Маркета нет строк начисления услуг.")
    return Reconciliation("ym_services", "ym_service_cost", total, count, external_store_id=_one_store(stores),
                          reported_total=control, scope=coverage.scope("ym_services"))


def _service_control(sheet, coverage):
    """An explicitly labelled grand total only. Never infer a control from equal numbers."""
    hit = single_header(sheet, (_SERVICE, _COST))
    if hit is None:
        return None
    start, cols = hit
    coverage.preamble(sheet, start)
    _check_group(sheet.rows[start][1], _upper(sheet, start), cols[_COST], _SERVICES, _COST)
    rows = [r for _, r in sheet.rows[start + 1:] if any(v not in _BLANK for v in r.values())]
    if len(rows) == 1 and norm(rows[0].get(cols[_SERVICE])) in _TOTALS:
        if (value := _subtotal(rows[0], cols[_COST])) is not None:
            return value
    raise ReportError("Не удалось отделить контрольный итог от детализации услуг Маркета.")


def _order_companion(sheet):
    for marker in ("Статус платежа покупателя", "Доп.выручка от умного предложения"):
        hit = single_header(sheet, (_STORE, _ORDER, "Все услуги Маркета за заказы", marker))
        if hit is not None:
            start, cols = hit
            return {_store_id(row.get(cols[_STORE])) for _, row in sheet.rows[start + 1:]
                    if any(v not in _BLANK for v in row.values())}
    return None


def parse_workbook(sheets: tuple[Sheet, ...]) -> Reconciliation:
    """One result per book. Use this in batch rather than summing per-sheet hits."""
    reports, controls, parts = [], [], []
    coverage = _Coverage()
    extra_tables = False
    companion_stores = []
    for sheet in sheets:
        detail = _service_part(sheet, coverage)
        if detail is not None:
            parts.append(detail)
        payments, orders = _payments(sheet, coverage), reconcile_orders(sheet)
        reports.extend(r for r in (payments, orders) if r is not None)
        if detail is not None or payments or orders:
            continue
        control = _service_control(sheet, coverage)
        if control is not None:
            controls.append(control)
        elif (ids := _order_companion(sheet)) is not None:
            companion_stores.append(ids)
        elif _metadata_sheet(sheet):
            coverage.sections.append([_metadata_line(row) for _, row in sheet.rows])
        elif len(sheet.rows) > 1 or any(sum(v not in _BLANK for v in row.values()) > 1 or
                                        any(isinstance(v, Decimal) for v in row.values())
                                        for _, row in sheet.rows):
            extra_tables = True
        else:
            coverage.sections.append(["?"])  # unknown note may qualify the reporting period
    if parts:
        if reports or companion_stores or extra_tables or len(controls) > 1:
            raise ReportError(_AMBIGUOUS)
        total, count, stores, services = ZERO, 0, set(), set()
        for subtotal, rows, ids, labels, _ in parts:
            if services & labels:
                raise ReportError("Одна услуга Маркета встречается в нескольких детализациях.")
            services.update(labels)
            stores.update(ids)
            total += subtotal
            count += rows
        if not count or (controls and total != controls[0]):
            raise ReportError("Сумма детализации услуг Маркета не подтверждена.")
        covered = [control for _, rows, _, _, control in parts if rows]
        reported = controls[0] if controls else sum(covered, ZERO) if None not in covered else None
        return Reconciliation("ym_services", "ym_service_cost", total, count,
                              external_store_id=_one_store(stores), reported_total=reported,
                              scope=coverage.scope("ym_services"),
                              periods=declarations(line for section in coverage.sections for line in section))
    if len(reports) != 1 or controls or extra_tables:
        raise ReportError(_AMBIGUOUS)
    if companion_stores:
        if reports[0].format != "ym_orders":
            raise ReportError(_AMBIGUOUS)
        _one_store({reports[0].external_store_id}.union(*companion_stores))
    report = reports[0]
    periods = report.periods + declarations(line for section in coverage.sections for line in section)
    return replace(report, periods=periods,
                   scope=coverage.scope(report.format) if report.format == "ym_netting" else report.scope)

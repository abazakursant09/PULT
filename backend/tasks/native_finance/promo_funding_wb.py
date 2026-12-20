"""Narrow WB promo proof from the original weekly statement and its detail."""

from decimal import Decimal, DecimalException
import re

from .wb_evidence import _body, _match, _period, _statements, _looks_weekly
from .sku_movement_adapters import _column, _wb_shop, _wb_shop_columns
from . import wb, wb_weekly
from .model import norm
from .xlsx import ReportError, read_xlsx


_NOTE = ("WB: только явно указанные компоненты. Неизвестная сумма не равна нулю. "
         "Строки не складываются в общий бюджет акции или в корректировку выручки.")
_UPLOAD = ("Загрузите основную недельную сводку WB и её исходную XLSX-детализацию "
           "с тем же магазином, номером, типом, периодом и валютой RUB.")
_COMPARE = "Сверьте начисления и возвраты по указанному столбцу детализации WB."
# The official WB detail guide defines these columns separately. Its seller
# markdown and platform discount columns are percentages/embedded prices, not
# exact funding amounts. The offer describes the WB compensation transfer.
_COMPONENTS = (
    ("Сумма, удержанная за начисленные баллы программы лояльности",
     "Кешбэк, начисленный за счёт продавца", "seller", _COMPARE),
    ("Стоимость участия в программе лояльности",
     "Комиссия продавца за кешбэк (не скидка покупателю)", "seller", _COMPARE),
    ("Компенсация скидки по программе лояльности",
     "Компенсация от WB за списанные баллы", "market",
     "Компенсация уже учтена в «Продажа» сводки. Не прибавляйте её повторно; "
     "выплата WB не устанавливает, кто изначально оплатил начисление баллов."),
)


def _unknown(label, action, refs=()):
    return dict(label=label, payer="unknown", refs=list(refs), action=action)


def _out(action, rows=None):
    return dict(note=_NOTE, action=action,
                rows=rows if rows is not None else [_unknown("Финансирование акций WB не подтверждено", action)])


def _rubles(cents):
    whole, fraction = divmod(abs(cents), 100)
    return f"{'−' if cents < 0 else ''}{whole:,}".replace(",", " ") + f",{fraction:02d} ₽"


def _kopecks(value):
    # Native XLSX numbers are Decimal; never round a non-kopeck amount.
    raw = str(value).strip().replace(",", ".")
    if not re.fullmatch(r"[0-9]{1,15}(?:\.[0-9]{1,2}0*|\.0+)?", raw):
        return None
    amount = Decimal(raw)
    numerator, denominator = amount.as_integer_ratio()
    cents, remainder = divmod(numerator * 100, denominator)
    return None if remainder else cents


def _rub_currency(value):
    return norm(value) in {"rub", "руб", "руб.", "₽"}


def _component(rows, column, cols):
    cents, hits = 0, []
    for number, row in rows:
        value = row.get(column)
        if value in (None, ""):
            continue
        amount = _kopecks(value)
        if amount == 0:
            continue
        kind = norm(row.get(cols[wb._TYPE]))
        if (amount is None or kind not in {"продажа", "возврат"}
                or norm(row.get(cols[wb._REASON])) != kind):
            return None
        cents += amount if kind == "продажа" else -amount
        hits.append(number)
    return (cents, hits) if hits else None


def _projection(sheet, sheet_number, matched, report, period):
    cols, _, rows = matched
    head, _ = wb._header(sheet, (wb._TYPE, wb._REASON, wb._GOODS, wb._SKU))
    header = sheet.rows[head][1]
    source = f"Детализация WB № {report} · {period} · лист {sheet_number}"
    suffix = f" · по явным строкам, без разбивки по SKU · {period}"
    out = []
    for field, label, payer, action in _COMPONENTS:
        column = _column(header, norm(field))
        proof = _component(rows, column, cols) if column is not None else None
        if proof is None:
            out.append(_unknown(label + suffix, f"Нужны однозначные рублёвые операции в столбце «{field}»."))
            continue
        cents, hits = proof
        positions = ", ".join(map(str, hits[:5]))
        if len(hits) > 5:
            positions += f" и ещё {len(hits) - 5}"
        out.append(dict(label=label + suffix, payer=payer, **{payer: _rubles(cents)},
                        refs=[f"{source}, строки {positions}: «{field}»"], action=action))
    out.append(_unknown("Скидки продавца, WB и софинансирование" + suffix,
                        "Нужны отдельные рублёвые суммы и плательщики. Цена со скидкой, "
                        "процент или ноль не доказывают сумму; учтённое софинансирование "
                        "не вычитается снова.", [source]))
    return _out("Сверьте указанные компоненты в недельной детализации WB.", out)


def wb_promo_funding(books, *, read_book=read_xlsx) -> dict:
    """Project the latest supplied main-report period; no fallback to older proof."""
    try:
        books = tuple(dict.fromkeys(books))
        summaries = [book for book in books if _looks_weekly(book, read_book=read_book)]
        controls = _statements(summaries, read_book=read_book)
        main = {doc: control for doc, control in controls.items() if control[2] == "Основной"}
        if not main:
            return _out(_UPLOAD)
        latest = max(control[0] for control in main.values())
        targets = [doc for doc, control in main.items() if control[0] == latest]
        conflict = "Оставьте один однозначный основной отчёт WB и одну его детализацию за выбранный период."
        if len(targets) != 1:
            return _out(conflict)
        target, = targets
        start, end, _, _, shop = main[target]
        if (not shop or start.weekday() != 0 or (end - start).days != 6 or
                not re.fullmatch(r"[1-9][0-9]{0,14}", target)):
            return _out(_UPLOAD)
        if any(doc != target and lo <= end and start <= hi for doc, (lo, hi, *_) in main.items()):
            return _out(conflict)

        rub = False
        matches = []
        for book in books:
            for sheet_number, sheet in enumerate(read_book(book), 1):
                if book in summaries:
                    lines = wb_weekly.statement_lines(sheet)
                    if lines:
                        head, _ = wb._header(sheet, wb_weekly._BASE)
                        column = _column(sheet.rows[head][1], "валюта")
                        for line, (_, row) in zip(lines, _body(sheet, head), strict=True):
                            if line["statement"] == target:
                                rub = _rub_currency(row.get(column))
                detail = wb.reconcile(sheet)
                if detail is None:
                    continue
                if detail.scope not in controls:
                    return _out(conflict)  # Cannot rule out a competing version.
                lo, hi, kind, _, _ = controls[detail.scope]
                if wb_weekly._detail_period(detail, None) != f"{lo}/{hi}":
                    return _out(_UPLOAD)
                if detail.scope == target:
                    matches.append((sheet, sheet_number, detail))
                elif kind != "Основной" and lo <= end and start <= hi:
                    # A different report type must actually attest its own
                    # type before it can be excluded as a competing detail.
                    head, _ = wb._header(sheet, (wb._TYPE, wb._REASON, wb._GOODS, wb._SKU))
                    kind_column = _column(sheet.rows[head][1], "тип отчета")
                    if {norm(row.get(kind_column)) for _, row in _body(sheet, head)} != {norm(kind)}:
                        return _out(conflict)
        if len(matches) > 1:
            return _out(conflict)
        if not rub or not matches:
            return _out(_UPLOAD)

        sheet, sheet_number, detail = matches[0]
        matched = _match(sheet, detail, main[target])
        if matched is None:
            return _out(_UPLOAD)
        head, _ = wb._header(sheet, (wb._TYPE, wb._REASON, wb._GOODS, wb._SKU))
        header = sheet.rows[head][1]
        currency = _column(header, "валюта")
        shop_columns = _wb_shop_columns(header)
        if (not matched[2] or len({n for n, _ in matched[2]}) != len(matched[2]) or
                any(_wb_shop(shop_columns, row) != shop or
                    (currency is not None and not _rub_currency(row.get(currency)))
                    for _, row in matched[2])):
            return _out(_UPLOAD)
        return _projection(sheet, sheet_number, matched, target, _period(start, end))
    except (ReportError, wb.period.PeriodUnclear, DecimalException):
        # Native parser errors may carry unredacted input values.
        return _out(_UPLOAD)

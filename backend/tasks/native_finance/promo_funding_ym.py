"""Read-only promo evidence from controlled Yandex Market payment workbooks."""

from collections import defaultdict
from . import yandex as ym
from .explain_ym import _trace
from .model import identifier, money, norm, single_header
from .xlsx import ReportError, read_xlsx


_REQUIRED = (ym._ID, ym._STORE, ym._AMOUNT, ym._TYPE, ym._DATE)
# Exact sources from Yandex's financial-report documentation. Neither customer
# bonuses nor the Market Points report are these ruble transaction sources.
_ACCRUAL = "Компенсация за скидку"
_REVERSAL = "Возврат компенсации за скидку"
_KINDS = {norm(_ACCRUAL): {"начисление"}, norm(_REVERSAL): {"возврат", "удержание"}}
_ACTION = ("Сверьте отчёт «О платежах за период» за полный месяц одного магазина. "
           "Проверьте долю магазина в деталях софинансирования в «По заказам», баллы — по отчёту о баллах.")
_NOTE = ("Показаны только подтверждённые денежные операции, отдельно от баллов и взаимозачётов. "
         "Вклад продавца не подтверждён и не рассчитан по ценам. Отсутствие суммы не означает ноль.")


def _unknown(label):
    return dict(label=label, payer="unknown", refs=[], action=_ACTION)


def _rubles(kopecks):
    rubles, cents = divmod(abs(kopecks), 100)
    grouped = f"{rubles:,}".replace(",", " ")
    return f"{'−' if kopecks < 0 else ''}{grouped},{cents:02d} ₽"


def _payment_rows(sheet, hit, period, sheet_no):
    """Split the native accrual/refund buckets by their exact source, not payout."""
    start, cols = hit
    source = ym._column(sheet.rows[start][1], ym._SOURCE)
    if source is None:
        return [], None
    seen = set()
    components = defaultdict(list)
    for number, row in sheet.rows[start + 1:]:
        origin = norm(row.get(source))
        if origin not in _KINDS:
            continue
        kind = norm(row.get(cols[ym._TYPE]))
        event = row.get(cols[ym._ID])
        if kind not in _KINDS[origin] or not ym._single_event_id(event):
            raise ReportError("Не подтверждён тип или идентификатор операции со скидкой.")
        event_id = identifier(event)
        if event_id in seen:
            continue  # native reconciliation already checked the duplicate's fingerprint
        seen.add(event_id)
        raw = row.get(cols[ym._AMOUNT])
        amount = money(raw)
        if (not isinstance(raw, str) and raw != amount) or (kind == "начисление" and amount < 0):
            raise ReportError("Сумма операции со скидкой не выражена в целых копейках.")
        kopecks = int(amount * 100)
        components[origin].append((number, kopecks if kind == "начисление" else -abs(kopecks)))

    rows = [
        dict(label=f"{label} — по магазину, {period}, суммарно по SKU",
             payer="market", market=_rubles(sum(amount for _, amount in entries)),
             refs=[f"«О платежах», {period}, лист {sheet_no}, строки "
                   + ", ".join(str(number) for number, _ in entries)],
             action=_ACTION)
        for label in (_ACCRUAL, _REVERSAL)
        if (entries := components[norm(label)])
    ]
    subtotal = None
    if rows:
        subtotal = dict(
            period=period,
            amount=_rubles(sum(amount for entries in components.values() for _, amount in entries)),
            refs=[ref for row in rows for ref in row["refs"]],
        )
    return rows, subtotal


def ym_promo_funding(books, *, read_book=read_xlsx):
    """Project cash evidence from validated workbook views; never estimate a promo split."""
    by_period = defaultdict(list)
    unresolved = False
    seen = set()
    event_scopes = {}
    for raw in books:
        if raw in seen:
            continue
        seen.add(raw)
        try:
            sheets = read_book(raw)
            details = [(number, sheet, hit) for number, sheet in enumerate(sheets, 1)
                       if (hit := single_header(sheet, _REQUIRED)) is not None]
            if not details:
                continue  # e.g. orders, services or points; none is a ruble payment bucket
            report = ym.parse_workbook(sheets)
            if (report.format != "ym_netting" or not report.scope or not report.external_store_id
                    or len(details) != 1):
                unresolved = True
                continue
            event_ids, _ = _trace(sheets)
            for event_id in event_ids:
                # The same transaction cannot belong to two transaction months.
                # Exact byte replays were removed above; same-month alternatives
                # are handled by the one-version check below.
                if event_scopes.setdefault(event_id, report.scope) != report.scope:
                    unresolved = True
            by_period[report.scope].append((report, details[0]))
        except ReportError:
            # An unreadable or ambiguous candidate cannot be ruled out as a
            # competing report. Do not select a winner based on input order.
            unresolved = True

    rows, subtotals = [], []
    stores = {report.external_store_id for candidates in by_period.values() for report, _ in candidates}
    if not unresolved and len(stores) == 1:
        for period, candidates in sorted(by_period.items()):
            if len(candidates) != 1:
                rows.append(_unknown(f"{period} — несколько отчётов о платежах; сумма не подтверждена"))
                continue
            report, (number, sheet, hit) = candidates[0]
            matched = []
            if report.reported_total == report.total:
                try:
                    matched, subtotal = _payment_rows(sheet, hit, period, number)
                    if subtotal is not None:
                        subtotals.append(subtotal)
                except ReportError:
                    pass
            rows.extend(matched or [_unknown(f"{period} — денежная компенсация не подтверждена")])
    return dict(note=_NOTE, action=_ACTION,
                rows=rows or [_unknown("Денежная компенсация по магазину и периоду не подтверждена")],
                **({"compensationSubtotals": subtotals} if subtotals else {}))

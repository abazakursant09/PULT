"""Strict, read-only admission of original-format XLSX to the local finance preview."""
from datetime import date
from decimal import Decimal
from pathlib import Path
import re

from . import explain_ozon, ozon, period, wb, yandex
from .model import norm, single_header
from .report_preview import (
    MAX_BYTES, MAX_FILES, MAX_TOTAL_BYTES, BindingError, _Binding,
    _observe_wb, _ozon_shop_evidence, _ym_missing_shop, build_report_preview, is_canonical_store_id,
)
from .xlsx import ReportError, read_xlsx
from .provenance import ProvenanceError, ReviewedExports
from .provenance_views import reviewed_views


_DATE = r"[0-9]{4}-[0-9]{2}-[0-9]{2}"
_RANGE = re.compile(rf"{_DATE}/{_DATE}")
_FORMS = {
    "wildberries": "WB: исходная сводка и детализация отчёта реализации",
    "ozon": "Ozon: исходный отчёт о реализации или отчёт по начислениям",
    "yandex": "Яндекс Маркет: исходный отчёт «По заказам», «По платежам» или «По стоимости услуг»",
}


class IntakePeriodError(ReportError):
    def __init__(self, reason, market, expected=()):
        self.reason = reason
        windows = ", ".join(span.replace("/", " — ") for span in expected)
        if reason == "intake_period_selection":
            detail = "Укажите один или два закрытых непересекающихся периода, которые должны быть указаны в XLSX."
        elif reason == "intake_period_mismatch":
            detail = f"{_FORMS[market]}. Комплект не совпадает с выбранными периодами: {windows}. Добавьте недостающий период или уберите посторонний файл."
        else:
            detail = f"{_FORMS[market]}. В оригинале нет однозначных границ отчёта. Нужна выгрузка с указанным периодом; имя файла и даты отдельных операций его не подтверждают."
        super().__init__(detail + " Суммы не рассчитаны.")


def _expected_windows(value, market):
    if not isinstance(value, str) or not 1 <= len(value) <= 43:
        raise IntakePeriodError("intake_period_selection", market)
    spans = sorted(value.split(","))
    if len(spans) not in (1, 2) or any(not _RANGE.fullmatch(s) for s in spans):
        raise IntakePeriodError("intake_period_selection", market)
    try:
        bounds = [tuple(date.fromisoformat(d) for d in s.split("/")) for s in spans]
    except ValueError:
        raise IntakePeriodError("intake_period_selection", market) from None
    if (any(lo > hi or hi >= date.today() or (hi-lo).days > 366 for lo,hi in bounds)
            or len(bounds)==2 and bounds[0][1] >= bounds[1][0]):
        raise IntakePeriodError("intake_period_selection", market)
    return tuple(spans)


def _single(spans, market, expected):
    values = set(spans)
    if len(values) != 1 or not next(iter(values)):
        raise IntakePeriodError("intake_period_unproven", market, expected)
    return next(iter(values))


def _wb_windows(books, store, expected):
    market = "wildberries"
    binding, reports = _Binding(store), []
    for _, sheets in books:
        for sheet in sheets:
            summary = wb._header(sheet, (wb._REPORT,wb._REPORT_TYPE,wb._CONTROL))
            detail = wb._header(sheet, (wb._TYPE,wb._REASON,wb._GOODS,wb._SKU))
            if bool(summary) == bool(detail):
                raise ReportError("Нужен оригинал сводки или детализации отчёта реализации WB.")
            _observe_wb(binding,sheet,(summary or detail)[0])
            reports.append((sheet,bool(summary)))
    binding.require_match()
    declared, details, windows = {}, [], set()
    try:
        for sheet, summary in reports:
            if not summary:
                details.append(wb.reconcile(sheet))
                continue
            info = wb.reconcile_summary(sheet)
            for _,ref,_ in info.evidence:
                spans = [p for number,p in info.statement_periods if number==ref]
                span = _single([*spans,*info.periods],market,expected)
                declared.setdefault(ref,set()).add(span)
                windows.add(span)
        for info in details:
            # A linked summary may supply the period only for the same statement.
            # It never supplies the identity of a different document.
            companions = declared.get(info.scope,set())
            span = _single([*info.periods,*companions],market,expected)
            windows.add(span)
    except (period.PeriodConflict,period.PeriodUnclear):
        raise IntakePeriodError("intake_period_unproven",market,expected) from None
    return windows


def _ozon_windows(books, store, expected):
    market = "ozon"
    binding, reports = _Binding(store), []
    accrual_head = (ozon._ID,ozon._BOOKED,ozon._GROUP,ozon._KIND)
    for raw, sheets in books:
        accruals = [(sheet,hit) for sheet in sheets if (hit := single_header(sheet,accrual_head))]
        for sheet,hit in accruals:
            ids,invalid = _ozon_shop_evidence(sheet)
            binding.observe(ids,incomplete=invalid)
            reports.append((sheet,hit,None))
        if accruals:
            if len(accruals)!=len(sheets):
                raise ReportError("Разделите XLSX Ozon с несопоставимыми листами.")
            continue
        try:
            realization = explain_ozon._read(raw,sheets=sheets)
        except ReportError:
            # Identity still takes precedence if the labelled shop is absent.
            for sheet in sheets:
                ids,invalid = _ozon_shop_evidence(sheet)
                binding.observe(ids,incomplete=invalid)
            binding.require_match()
            raise IntakePeriodError("intake_period_unproven",market,expected) from None
        if not realization or len(sheets)!=1:
            raise ReportError("Нужен исходный отчёт о реализации или отчёт по начислениям Ozon.")
        sheet,_,_,month = realization
        ids,invalid = _ozon_shop_evidence(sheet)
        binding.observe(ids,incomplete=invalid)
        reports.append((sheet,None,month))
    binding.require_match()
    windows = set()
    for sheet,hit,month in reports:
        if month:
            windows.add(_single([period.span(month)],market,expected))
            continue
        start,cols = hit
        try:
            _, bounds = ozon._coverage(sheet.rows[:start],monthly=False)
            if not bounds or any(norm(v).startswith("фильтр") for _,row in sheet.rows[:start] for v in row.values()):
                raise IntakePeriodError("intake_period_unproven",market,expected)
            lo,hi = bounds
            for _, row in sheet.rows[start+1:]:
                if not any(row.get(cols[k]) not in (None,"") for k in (ozon._GROUP,ozon._KIND)):
                    continue
                raw_day = row.get(cols[ozon._BOOKED])
                if isinstance(raw_day,Decimal) and sheet.date_epoch is not None:
                    raw_day = sheet.source_date(raw_day)
                day = ozon._booking_day(raw_day)
                if not day or not lo <= day <= hi:
                    raise IntakePeriodError("intake_period_unproven",market,expected)
        except ReportError:
            raise IntakePeriodError("intake_period_unproven",market,expected) from None
        windows.add(lo.isoformat()+"/"+hi.isoformat())
    return windows


def _ym_windows(books, store, expected):
    market = "yandex"
    binding, reports = _Binding(store), []
    for _,sheets in books:
        missing = _ym_missing_shop(sheets)
        try:
            report = yandex.parse_workbook(sheets)
        except ReportError as exc:
            if str(exc) == "Для сверки магазина скачайте в Маркете отчёт с фильтром по этому магазину.":
                raise BindingError("report_store_ids_mixed") from None
            if missing:
                raise BindingError("report_store_id_missing") from None
            raise
        binding.observe([report.external_store_id],incomplete=missing)
        reports.append(report)
    binding.require_match()
    windows = set()
    for report in reports:
        span = _single(report.periods,market,expected)
        if report.format in {"ym_services","ym_netting"} and (
                not report.scope or period.span(report.scope)!=span):
            raise IntakePeriodError("intake_period_unproven",market,expected)
        windows.add(span)
    return windows


_CHECKS = {"wildberries":_wb_windows,"ozon":_ozon_windows,"yandex":_ym_windows}


def _prepared_book(market, store, raw, expected, register):
    sheets = read_xlsx(raw)
    if register is None or not (receipt := register.lookup(raw,market,store)):
        return sheets,False
    views = reviewed_views(market,sheets,store)
    # A conflicting receipt cannot be silently ignored even if a workbook has an ID.
    actual = _CHECKS[market]([(raw,views or sheets)],store,expected)
    if actual!=set(receipt.periods):
        raise ProvenanceError("export_period_mismatch")
    return views or sheets, views is not None


def build_intake_preview(market, store, raw_books, selected, *, register=None):
    checks = _CHECKS
    if market not in checks:
        raise ReportError("Нужен исходный XLSX выбранной площадки.")
    if not is_canonical_store_id(store):
        raise BindingError("store_id_not_configured")
    expected = _expected_windows(selected,market)
    if (not raw_books or len(raw_books)>MAX_FILES or any(not r or len(r)>MAX_BYTES for r in raw_books)
            or sum(map(len,raw_books))>MAX_TOTAL_BYTES):
        raise ReportError("Превышен размер файла или комплекта XLSX.")
    unique = tuple(dict.fromkeys(raw_books))
    books, confirmed = [], 0
    for raw in unique:
        sheets,reviewed = _prepared_book(market,store,raw,expected,register)
        confirmed += reviewed
        books.append((raw,sheets))
    observed = checks[market](books,store,expected)
    if observed!=set(expected):
        raise IntakePeriodError("intake_period_mismatch",market,expected)
    preview = (build_report_preview(market,store,list(unique),reviewed_views=dict(books)) if confirmed else
               build_report_preview(market,store,list(unique)))
    return {**preview,"intake":{"periods":list(expected),"files":len(unique),
                              **({"reviewedFiles":confirmed} if confirmed else {})}}


class IntakeReviewError(ReportError):
    def __init__(self,cause,review):
        self.reason=getattr(cause,"reason","intake_file_unproven")
        self.document_review=review
        self.cause=cause
        super().__init__(str(cause))


def _document_next(cause):
    reason=getattr(cause,"reason","intake_file_unproven")
    if reason=="report_store_id_missing":
        return "Нужно подтверждение события выгрузки именно этого XLSX, его магазина и периода. Выбор магазина в форме не заменяет подтверждение."
    if reason in {"report_store_id_mismatch","report_store_ids_mixed","export_scope_mismatch"}:
        return "Сверьте площадку и магазин в исходном отчёте или в проверенной записи выгрузки."
    if reason.startswith("intake_period") or reason=="export_period_mismatch":
        return "Сверьте даты в исходном XLSX и в записи выгрузки. Имя файла и даты отдельных операций не подтверждают период."
    return "Проверьте, что это исходный финансовый отчёт выбранной площадки."


def _has_accruals(sheets):
    return any(single_header(s,(ozon._ID,ozon._BOOKED,ozon._GROUP,ozon._KIND)) for s in sheets)


def _document_review(market,store,raw_books,expected,register,accepted):
    seen,documents,accrual_periods = {},[],set()
    for index,raw in enumerate(raw_books,1):
        if raw in seen:
            documents.append(dict(index=index,status="duplicate",periods=[],note=f"Точная копия файла № {seen[raw]}. Повтор не учитывается."))
            continue
        seen[raw]=index
        reviewed=False
        try:
            sheets,reviewed=_prepared_book(market,store,raw,expected,register)
            actual=_CHECKS[market]([(raw,sheets)],store,expected)
            if not actual or not actual.issubset(expected):
                raise IntakePeriodError("intake_period_mismatch",market,expected)
            if market=="ozon" and _has_accruals(sheets):
                accrual_periods.update(actual)
            method="Проверена квитанция выгрузки." if reviewed else "Магазин и период подтверждены по самому XLSX."
            documents.append(dict(index=index,status="accepted" if accepted else "checked",periods=sorted(actual),note=method))
        except ReportError as exc:
            if accepted and market=="wildberries" and isinstance(exc,IntakePeriodError) and exc.reason=="intake_period_unproven":
                # The only extra evidence allowed at bundle level is the
                # same-store WB summary for the exact statement of a detail.
                note="Файл принят в составе комплекта; период подтверждён вместе со связанным отчётом."
                documents.append(dict(index=index,status="accepted",periods=[],note=note))
            else:
                documents.append(dict(index=index,status="hold",periods=[],note=_document_next(exc)))
    if not accepted:
        calculation="Комплект на HOLD. Даже проверенные файлы пока не используются для расчёта."
    elif market=="ozon" and set(expected)-accrual_periods:
        missing=", ".join(x.replace("/"," — ") for x in sorted(set(expected)-accrual_periods))
        calculation=("Формы реализации приняты. Для полной сверки расходов нужен XLSX «Отчёт по начислениям» "
                     f"за {missing}. Отсутствие начислений не означает нулевые расходы.")
    elif market=="wildberries":
        calculation="Проверяем суммы по принятым формам. Разрез по товарам доступен только при проверенной детализации."
    elif market=="yandex":
        calculation="Финансовые формы приняты. Они не подтверждают складской резерв и не снимают HOLD на отправку."
    else:
        calculation="Доступны только показатели, подтверждённые принятым комплектом."
    return {"documents":documents,"calculation":calculation}


def build_intake_document_preview(market,store,raw_books,selected,*,register=None):
    """Local only: show safe per-file metadata without confusing admission and results."""
    expected=_expected_windows(selected,market)
    try:
        result=build_intake_preview(market,store,raw_books,selected,register=register)
    except ReportError as exc:
        if (not raw_books or len(raw_books)>MAX_FILES or any(not r or len(r)>MAX_BYTES for r in raw_books)
                or sum(map(len,raw_books))>MAX_TOTAL_BYTES or not is_canonical_store_id(store) or market not in _CHECKS):
            raise
        raise IntakeReviewError(exc,_document_review(market,store,raw_books,expected,register,False)) from None
    return {**result,"documentReview":_document_review(market,store,raw_books,expected,register,True)}


class ReviewedRegistryUnavailable(RuntimeError):
    """The configured authority could not be read; never downgrade to no registry."""


def build_configured_intake_preview(market, store, raw_books, selected, *, reviewed_path):
    register = None
    if reviewed_path is not None:
        path = Path(reviewed_path)
        try:
            if not path.is_absolute() or not path.is_file():
                raise ValueError("An absolute registry file is required")
            # One snapshot per calculation. An operator can atomically replace it
            # or remove a receipt without restarting the application.
            register = ReviewedExports.from_local_file(path)
        except (OSError, ValueError, RecursionError):
            raise ReviewedRegistryUnavailable() from None
    return build_intake_document_preview(market, store, raw_books, selected, register=register)

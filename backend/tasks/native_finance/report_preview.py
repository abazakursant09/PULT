"""Stateless XLSX preview for a single externally identified shop."""
from collections import defaultdict
from datetime import date
from hashlib import sha256
import re

from . import explain_ozon as realization, explain_wb, ozon, wb, wb_weekly, yandex
from .ads_review_ozon import ozon_ads_review
from .ads_review_wb import wb_ads_review
from .ads_review_ym import ym_ads_review
from .logistics_growth_ozon import ozon_logistics_growth
from .logistics_growth_wb import wb_logistics_growth
from .logistics_growth_ym import ym_logistics_growth
from .model import headers, norm, single_header
from .ozon_sku_report import _ozon_rows
from .promo_funding_ozon import ozon_promo_funding
from .promo_funding_wb import wb_promo_funding
from .promo_funding_ym import ym_promo_funding
from .sku_movement_adapters import _wb_shop_columns
from .wb_evidence import _body, _looks_weekly, delivery_controls, summary_control
from .xlsx import MAX_BYTES, ReportError, read_xlsx

MAX_FILES = 12
MAX_TOTAL_BYTES = 2 * MAX_BYTES
_UNKNOWN = "Не удалось определить форму XLSX. Загрузите исходные финансовые отчёты выбранной площадки."
_CANONICAL_ID = re.compile(r"[1-9][0-9]{0,31}")
_OZON_SHOP_LABELS = {"id магазина", "идентификатор магазина"}
_OZON_INLINE_SHOP = re.compile(r"(?:id магазина|идентификатор магазина)\s*[:№]?\s*([1-9][0-9]{0,19})")
_OZON_ACCRUAL_HEADER = (ozon._ID, ozon._BOOKED, ozon._GROUP, ozon._KIND)
_OZON_REALIZATION_HEADER = (ozon._SKU, "Артикул", "Название товара")
_YM_WITHOUT_STORE = (
    (yandex._ID, yandex._AMOUNT, yandex._TYPE, yandex._DATE),
    (yandex._ORDER, yandex._SKU, yandex._PRICE, yandex._UNITS),
    (yandex._ACT, yandex._COST),
    (yandex._ACT, yandex._STORAGE),
)


class BindingError(ReportError):
    """Fixed preview binding refusals; no source or configured IDs in the message."""

    _DETAILS = {
        "store_id_not_configured": "Нет независимо подтверждённого ID магазина.",
        "report_store_id_missing": "В исходном XLSX нет однозначного ID магазина. Скачайте отчёт выбранного магазина с его ID; не добавляйте ID вручную.",
        "report_store_id_mismatch": "Отчёт относится к другому магазину. Скачайте исходные отчёты выбранного магазина.",
        "report_store_ids_mixed": "В комплекте XLSX указаны разные ID магазинов. Загрузите исходные отчёты только выбранного магазина.",
    }

    def __init__(self, reason: str):
        self.reason = reason
        super().__init__(self._DETAILS[reason])


def is_canonical_store_id(value: object) -> bool:
    return isinstance(value, str) and _CANONICAL_ID.fullmatch(value) is not None


class _Binding:
    def __init__(self, store):
        self.store = store
        self.ids = set()
        self.missing = False

    def observe(self, values, *, incomplete=False):
        ids = {value for value in values if is_canonical_store_id(value)}
        self.ids.update(ids)
        self.missing |= not ids or incomplete

    def require_match(self):
        if len(self.ids) > 1:
            raise BindingError("report_store_ids_mixed")
        if self.ids and self.ids != {self.store}:
            raise BindingError("report_store_id_mismatch")
        if self.missing or not self.ids:
            raise BindingError("report_store_id_missing")


def _observe_wb(binding, sheet, head):
    columns = _wb_shop_columns(sheet.rows[head][1])
    rows = _body(sheet, head)
    if not rows:
        binding.missing = True
    for _, row in rows:
        cells = [str(row[c]) for c, kind in columns if kind == "shop" and row.get(c) not in (None, "")]
        # A cabinet is never proof. Preserve refusal when the row supplies both
        # namespaces: the downstream WB evidence reader treats that as ambiguous.
        ambiguous = any(kind == "cabinet" and row.get(c) not in (None, "") for c, kind in columns)
        binding.observe(cells, incomplete=ambiguous or any(not is_canonical_store_id(v) for v in cells))


def _ozon_shop_evidence(sheet):
    ids, invalid = set(), False
    for _, row in sheet.rows[:12]:
        if headers(row, _OZON_REALIZATION_HEADER) or headers(row, _OZON_ACCRUAL_HEADER):
            break  # Only metadata, never a product name or accrual description.
        for col, value in row.items():
            label = norm(value)
            if label.rstrip(" :№") in _OZON_SHOP_LABELS:
                token = str(row.get(col + 1, ""))
                if re.fullmatch(r"[1-9][0-9]{0,19}", token):
                    ids.add(token)
                else:
                    invalid = True
            elif hit := _OZON_INLINE_SHOP.fullmatch(label):
                ids.add(hit[1])
    if not ids and not invalid and sheet.reviewed_shop is not None:
        ids.add(sheet.reviewed_shop)
    return ids, invalid


def _ozon_shop_id(sheet):
    ids, invalid = _ozon_shop_evidence(sheet)
    return next(iter(ids)) if len(ids) == 1 and not invalid else None


def _ym_missing_shop(sheets):
    """Recognize missing shop evidence without interpreting other ID columns."""
    for sheet in sheets:
        for fields in _YM_WITHOUT_STORE:
            if not single_header(sheet, fields):
                continue
            hit = single_header(sheet, (yandex._STORE, *fields))
            if not hit:
                return True
            head, columns = hit
            for _, row in _body(sheet, head):
                # The payment/service subtotal isn't a detail row; the parser
                # still has to validate its exact shape and amount.
                amount = next((columns[k] for k in (yandex._AMOUNT, yandex._COST, yandex._STORAGE)
                               if k in columns), None)
                rest = [v for c, v in row.items() if c != amount and v not in (None, "")]
                if amount is not None and len(rest) == 1 and norm(rest[0]) in yandex._TOTALS:
                    continue
                try:
                    yandex._store_id(row.get(columns[yandex._STORE]))
                except ReportError:
                    return True
    return False


def _wb_result(books, store):
    weekly = [raw for raw in books if _looks_weekly(raw, read_book=books.__getitem__)]
    binding = _Binding(store)
    for raw, sheets in books.items():
        recognized = False
        for sheet in sheets:
            header = wb_weekly._BASE if raw in weekly else (wb._TYPE, wb._REASON, wb._GOODS, wb._SKU)
            hit = wb._header(sheet, header)
            if hit is not None:
                recognized = True
                _observe_wb(binding, sheet, hit[0])
        if not recognized:
            raise ReportError(_UNKNOWN)
    binding.require_match()
    explain_wb._documents(weekly, read_book=books.__getitem__)
    controls, keys, details = defaultdict(dict), set(), []
    for raw, sheets in books.items():
        file_recognized = False
        for sheet in sheets:
            if raw in weekly:
                lines = wb_weekly.statement_lines(sheet)
                if not lines:
                    continue
                file_recognized = True
                head, _ = wb._header(sheet, wb_weekly._BASE)
                header = sheet.rows[head][1]
                for line, (number, row) in zip(lines, _body(sheet, head), strict=True):
                    proof = summary_control(number, row, line, header)
                    statement = line["statement"]
                    if statement in keys:
                        raise ReportError("Оставьте одну версию сводки WB за каждый номер отчёта.")
                    keys.add(statement)
                    start, end = map(date.fromisoformat, (line["start"], line["end"]))
                    if start.weekday() == 0 and (end-start).days == 6 and end < date.today():
                        controls[line["start"]][statement] = proof
                continue
            report = wb.reconcile(sheet)
            if report is None:
                continue
            file_recognized = True
            details.append(sheet)
        if not file_recognized:
            raise ReportError(_UNKNOWN)
    recent = {key: controls[key] for key in sorted(controls)[-2:]}
    delivery = delivery_controls(books, weekly, recent, locations=True)
    return wb_logistics_growth(recent, delivery), wb_ads_review(recent, details), wb_promo_funding(books, read_book=books.__getitem__)


def _ozon_result(books, store):
    groups, monthly_sheets, blocked = defaultdict(dict), {}, set()
    binding = _Binding(store)
    for raw, sheets in books.items():
        accruals = [sheet for sheet in sheets if single_header(sheet, _OZON_ACCRUAL_HEADER)]
        for sheet in accruals:
            ids, invalid = _ozon_shop_evidence(sheet)
            binding.observe(ids, incomplete=invalid)
        read = realization._read(raw,sheets=sheets)
        if read:
            sheet, report, document, period = read
            ids, invalid = _ozon_shop_evidence(sheet)
            binding.observe(ids, incomplete=invalid)
            if report.format in groups[period]:
                blocked.add(period)
                continue
            items = realization._items(sheet, report)
            groups[period][report.format] = (realization._View(period, document, items), store,
                                              _ozon_rows(sheet, report, items))
            if report.format == realization._MONTHLY:
                monthly_sheets[period] = sheet
        elif not accruals:
            raise ReportError(_UNKNOWN)
    binding.require_match()
    for period, forms in groups.items():
        if len({view.document for view, _, _ in forms.values()}) != 1:
            blocked.add(period)
    for period in blocked:
        groups.pop(period, None)
    sheets = [sheet for entries in books.values() for sheet in entries]
    logistics = ozon_logistics_growth(groups, sheets, _ozon_shop_id, blocked=blocked)
    ads = ozon_ads_review(groups, sheets, _ozon_shop_id, blocked=blocked)
    active = max(groups.keys() | blocked, default=None)
    # History must be re-proved from this upload, not carried over from a previous
    # screen. Preserve only a separate earlier comparison, never a current total.
    if active and not logistics['rows']:
        for earlier in sorted((p for p in groups if p < active), reverse=True):
            previous = ozon_logistics_growth(groups, sheets, _ozon_shop_id, period=earlier, blocked=blocked)
            if previous.get('total'):
                logistics['historical'] = previous
                if not ads['rows']:
                    earlier_ads = ozon_ads_review(groups, sheets, _ozon_shop_id, period=earlier, blocked=blocked)
                    if earlier_ads['rows']:
                        ads['historical'] = earlier_ads
                break
    return logistics, ads, ozon_promo_funding(groups, monthly_sheets, blocked)


def _ym_result(books, store):
    services = []
    incomplete_services = False
    binding = _Binding(store)
    for sheets in books.values():
        missing_shop = _ym_missing_shop(sheets)
        binding.missing |= missing_shop
        try:
            report = yandex.parse_workbook(sheets)
        except ReportError as exc:
            # Translate only these fixed parser diagnostics, not arbitrary detail.
            if str(exc) == "Для сверки магазина скачайте в Маркете отчёт с фильтром по этому магазину.":
                raise BindingError("report_store_ids_mixed") from None
            if str(exc) == "В отчёте Маркета нужен идентификатор одного магазина." or missing_shop:
                binding.missing = True
                continue
            raise
        if report.format not in {"ym_netting", "ym_orders", "ym_services"}:
            raise ReportError(_UNKNOWN)
        binding.observe([report.external_store_id])
        if report.format == "ym_services":
            if report.scope:
                services.append((report, sheets))
            else:
                incomplete_services = True
    binding.require_match()
    if incomplete_services:
        # An unscoped replacement must not silently make old months look current.
        # Keep the independent payments projection; do not impute a month from row dates.
        action = ("Замените неполный XLSX «По стоимости услуг» на выгрузку одного "
                  "магазина за закрытый календарный месяц без фильтров.")
        note = "Загружен отчёт «По стоимости услуг» без подтверждённого полного месяца. " + action
        withheld = dict(period=None, note=note, emptyAction=action, rows=[])
        return withheld, withheld.copy(), ym_promo_funding(books, read_book=books.__getitem__)
    period = max((report.scope for report, _ in services), default=None)
    return (ym_logistics_growth(services, period=period, store_id=store),
            ym_ads_review(services, period=period, store_id=store),
            ym_promo_funding(books, read_book=books.__getitem__))


_PROJECT = {"wildberries": _wb_result, "ozon": _ozon_result, "yandex": _ym_result}


def _sku_projection(market, books, store):
    if market == "wildberries":
        from .sku_basis_wb import build
    elif market == "ozon":
        from .sku_basis_ozon import build
    else:
        from .sku_basis_ym import build
    return build(books, store)


def _return_projection(market, books, store):
    if market == "wildberries":
        from .return_basis_wb import build
    elif market == "ozon":
        from .return_basis_ozon import build
    else:
        from .return_basis_ym import build
    return build(books, store)


def build_report_preview(market: str, external_store_id: str | None, raw_books: list[bytes], *, reviewed_views=None) -> dict:
    if market not in _PROJECT:
        raise ReportError(_UNKNOWN)
    if not is_canonical_store_id(external_store_id):
        raise BindingError("store_id_not_configured")
    if (not raw_books or len(raw_books) > MAX_FILES
            or any(not raw or len(raw) > MAX_BYTES for raw in raw_books)
            or sum(map(len, raw_books)) > MAX_TOTAL_BYTES):
        raise ReportError("Загрузите до 12 исходных XLSX, не больше 10 МБ на файл и 20 МБ вместе.")
    books = {raw: reviewed_views[raw] if reviewed_views is not None and raw in reviewed_views else read_xlsx(raw)
             for raw in sorted(set(raw_books),key=lambda raw:sha256(raw).digest())}
    logistics, ads, promo = _PROJECT[market](books, external_store_id)
    # Scope is enforced by the same preview for all projections. A SKU linkage
    # gap must not erase already verified, non-SKU expenses.
    try:
        sku_basis = _sku_projection(market, books, external_store_id)
    except ReportError:
        sku_basis = dict(period=None, rows=[],
                         note="Строки по товарам не удалось однозначно сверить в этом комплекте XLSX.")
    try:
        return_basis = _return_projection(market, books, external_store_id)
    except ReportError:
        return_basis = dict(rows=[], note="Строки возвратов не удалось однозначно сверить в этом комплекте XLSX.")
    from . import sku_logistics_ozon, sku_logistics_wb, sku_logistics_ym, return_trend
    latest = logistics["period"].split(" → ")[-1] if logistics.get("period") else None
    windows = []
    if market == "wildberries":
        sku_logistics = sku_logistics_wb.build(books, external_store_id, sku_basis, trend=windows)
        name, amount, cases = "сводку и детализации WB", "Сумма за возвращённый товар по WB", "операции возврата WB"
    elif market == "ozon":
        sku_logistics = sku_logistics_ozon.build_with_history(books, external_store_id, sku_basis, _ozon_shop_id, latest)
        windows = sku_logistics_ozon.return_windows(books, external_store_id, _ozon_shop_id, latest or sku_basis["period"])
        name, amount, cases = "обе формы реализации Ozon и XLSX «По начислениям»", "Возвраты в реализации Ozon", "связанные возвраты в реализации Ozon"
    else:
        sku_logistics = sku_logistics_ym.build(books, external_store_id, sku_basis)
        windows = sku_logistics_ym.return_windows(books, external_store_id)
        name, amount, cases = "XLSX Маркета «О платежах», «По заказам» и «По стоимости услуг»", "Возвраты платежей ЯМ", "возвраты платежей ЯМ; это не подтверждение возврата товара"
    trend = return_trend.project(windows, action=f"Сверьте {name}: нужны тот же магазин, закрытые периоды, связь с продажей и сходящиеся итоги. Сумму потерь не считаем.",
                                 refund_label=amount, case_label=cases)
    if market == "ozon" and len(windows) > 1 and (not windows[-1].complete or windows[-1].blocked):
        history = return_trend.project(windows[:-1], action="", refund_label=amount, case_label=cases)
        history["rows"] = [row for row in history["rows"] if "cost" in row]
        if history["rows"]:
            history["note"] = "Другой месяц. Только начисления из прежних сверенных XLSX; спорный месяц не включён. " + history["note"]
            trend["historical"] = history
    return dict(logisticsGrowth=logistics, adReview=ads, promoFunding=promo,
                skuBasis=sku_basis, returnBasis=return_basis, skuLogistics=sku_logistics, returnTrend=trend)

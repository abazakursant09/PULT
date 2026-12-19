"""Use the dated accrual ledger and explicit order-row keys, not rate assumptions."""
from collections import Counter, defaultdict
from dataclasses import replace
import re

from . import ozon
from .model import headers, money, norm, single_header
from .xlsx import ReportError
from .sku_charges import Charge, Ledger, attested, key, summarize


_GROUPS = {"вознаграждение ozon": "Комиссия", "услуги доставки": "Логистика", "продвижение и реклама": "Реклама"}
_POSTING_NAMESPACES = {"номер отправления","отправление"}


def _column(row, *labels):
    cols = [i for i,v in row.items() if norm(v) in labels]
    if len(cols) > 1:
        raise ReportError("Неоднозначная колонка в детализации начислений Ozon.")
    return cols[0] if cols else None


def _orders(sheet, products):
    for i,(_, top) in enumerate(sheet.rows[:39]):
        if i+1 == len(sheet.rows):
            continue
        h = headers(top,(ozon._SKU,"Артикул","Название товара"))
        bottom = sheet.rows[i+1][1]
        if not h or not headers(bottom,(ozon._SALES,ozon._RETURNS)):
            continue
        posting = [c for c,v in top.items() if norm(v) == "отправление"
                   and norm(bottom.get(c)) in {"номер","номер отправления","номер отправления озон"}]
        if len(posting) != 1:
            return {}
        found = defaultdict(set)
        for _, row in sheet.rows[i+2:]:
            if row.get(1) not in (None,"") and (sku := key(row.get(h[ozon._SKU]))) in products and (p := key(row.get(posting[0]))):
                found[p].add(sku)
        return found
    return {}


def _posting_key(row, explicit_col, typed_col, accrual_col):
    """Return (key, may use SKU-only). A native accrual ID is polymorphic."""
    typed = norm(row.get(typed_col)) in _POSTING_NAMESPACES
    raw = row.get(explicit_col)
    if raw not in (None,""):
        explicit = key(raw)
        if typed and explicit != key(row.get(accrual_col)):
            return None,False
        return explicit,False
    if typed:
        return key(row.get(accrual_col)),False
    # Even equality with a posting is not evidence that an untyped ID refers
    # to that posting. A separately attested campaign may still be SKU-only.
    return None,True


def _read(sheet, period, store, shop_id, order_sheet, products):
    hit = single_header(sheet,(ozon._ID,ozon._BOOKED,ozon._GROUP,ozon._KIND))
    if hit is None or shop_id(sheet) != store:
        return None
    head, cols = hit
    metadata = [n for n,row in sheet.rows[:head] if re.fullmatch(
        r"(?:id магазина|идентификатор магазина)(?:\s*[:№]\s*|\s+)" + re.escape(store),
        " ".join(norm(v) for _,v in sorted(row.items()) if v not in (None,""))
    )]
    if len(metadata) != 1:
        return None
    # The amount parser treats unfamiliar preamble labels as possible filters.
    # Consume only the exact independently attested shop row; retain other metadata and all line numbers.
    preamble = tuple((n, row) for n, row in sheet.rows[:head] if n not in metadata)
    _, bounds = ozon._coverage(preamble, monthly=False)
    # A bad table can raise before reconciliation returns its scope. Ignore
    # only a declared period entirely outside the month being reconciled.
    if bounds is not None and (bounds[1].isoformat()[:7] < period or bounds[0].isoformat()[:7] > period):
        return None
    report = ozon.reconcile_accruals(replace(sheet, rows=(*preamble, *sheet.rows[head:])))
    if report is None or report.scope != period or report.reported_total is None:
        return None
    if report.reported_total != report.total:
        raise ReportError("Итог отчёта Ozon о начислениях не совпадает с суммой строк.")
    positions = _orders(order_sheet, products)
    header = sheet.rows[head][1]
    sku_col = _column(header,"sku","sku ozon")
    posting = _column(header,"номер отправления","отправление")
    namespace = _column(header,"тип идентификатора начисления","тип id начисления")
    campaign = _column(header,"id кампании","идентификатор кампании")
    final = next(c for c,v in header.items() if norm(v) in ozon._FINAL)
    rows = []
    lost = 0
    for row_no,row in sheet.rows[head+1:]:
        group = norm(row.get(cols[ozon._GROUP]))
        category = _GROUPS.get(group)
        if not category:
            continue
        sku = key(row.get(sku_col))
        p,allow_sku_only = _posting_key(row,posting,namespace,cols[ozon._ID])
        value = money(row[final])
        if not value:
            continue
        can_link = attested(sku,p,products,positions,
                            sku_only=(allow_sku_only and category == "Реклама" and bool(key(row.get(campaign)))))
        if not can_link:
            lost += 1
            continue
        ordinal = (sku,p,category,norm(row.get(cols[ozon._KIND])),str(row.get(cols[ozon._BOOKED])),
                   key(row.get(cols[ozon._ID])),key(row.get(campaign)),value)
        rows.append((ordinal, Charge(sku,category,value,row_no,p)))
    repeats = Counter(s for s,_ in rows)
    ambiguous = {(c.sku,c.category) for signature,c in rows if repeats[signature] != 1}
    # ID начисления can be shared by rows of one posting; it is not a unique fee line.
    # If two otherwise indistinguishable signed rows remain, do not report the category as a subtotal.
    linked = tuple(c for _,c in rows if (c.sku,c.category) not in ambiguous)
    return Ledger("Отчёт Ozon о начислениях", linked, lost+len(rows)-len(linked))


def ozon_charges(acted, groups, order_sheets, sheets, shop_id):
    periods = sorted(groups)[-2:]
    ledgers = []
    for period in periods:
        forms = groups[period]
        order = forms.get(ozon.ORDER_VIEW)
        if not order or not order[1] or len(forms) != 2 or any(v[1] != order[1] for v in forms.values()):
            ledgers.append(None)
            continue
        view, store, _ = order
        # A conflicting or second eligible version is not an independent extra source.
        candidates = []
        malformed = False
        for sheet in sheets:
            if shop_id(sheet) != store:
                continue
            try:
                r = _read(sheet,period,store,shop_id,order_sheets[period],view.items)
            except ReportError:
                malformed = True
                continue
            if r:
                candidates.append(r)
        ledgers.append(candidates[0] if len(candidates) == 1 and not malformed else None)
    sku = acted.get("sku")
    while len(ledgers) < 2:
        ledgers.insert(0,None)
        periods.insert(0,"")
    has_different_shop = len({v[1] for p in periods for v in groups.get(p,{}).values() if v[1]}) > 1
    if has_different_shop:
        ledgers[0] = None  # Do not compare two stores by equal SKU.
    def month_index(period):
        y,m = map(int,period.split("-"))
        return y*12+m
    adjacent = not all(periods) or month_index(periods[1]) == month_index(periods[0])+1
    return summarize(*ledgers, sku=sku, periods=periods, comparable=adjacent,
                     note="Комиссия и доставка привязываются по паре SKU–отправление. ID начисления заменяет номер отправления только "
                          "если сам источник явно указывает тип «отправление». Реклама с явным SKU и ID кампании может быть без отправления. "
                          "Нужен сверенный отчёт о начислениях с тем же ID магазина. Несвязанные строки не распределены. "
                          "Это отдельные подтверждённые расходы, не итог прибыли.")

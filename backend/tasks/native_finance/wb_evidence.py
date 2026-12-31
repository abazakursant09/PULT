"""Control evidence for the WB report preview, independent of the legacy CSV importer."""
from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping
from datetime import date
from decimal import Decimal, InvalidOperation
from fractions import Fraction
import re

from . import explain_wb, wb, wb_weekly
from .model import money as cell_money, norm
from .sku_movement_adapters import _column, _wb_shop, _wb_shop_columns
from .xlsx import ReportError, read_xlsx

_GOODS = (wb._TYPE, wb._REASON, wb._GOODS, wb._SKU)

def _looks_weekly(raw, *, read_book=read_xlsx):
    # Select originals by header, not filename. Also send incomplete but identifiable
    # WB headers to the strict parser; do not silently discard a conflicting book.
    for sheet in read_book(raw):
        for _, row in sheet.rows[:40]:
            labels = {norm(v) for v in row.values()}
            numbered = bool(labels & wb._REPORT_LABELS)
            typed = "тип отчета" in labels
            goods = norm(wb._CONTROL) in labels
            if (goods and (numbered or typed or {"итого к оплате", "стоимость доставки"} <= labels)
                    or numbered and typed and labels.intersection({"итого к оплате", "стоимость доставки"})):
                return True
    return False

_DELIVERY = "Стоимость доставки"
_DIRECTION_BUCKETS = ("forward", "reverse", "unknown")

def _cents(value):
    if type(value) not in (str, Decimal, int):
        return None
    try:
        amount = Decimal(value)
    except InvalidOperation:
        return None
    if not amount.is_finite():
        return None
    numerator, denominator = amount.as_integer_ratio()
    cents, remainder = divmod(numerator * 100, denominator)
    return cents if not remainder else None

def _iso(value):
    if not isinstance(value, str):
        return None
    try:
        result = date.fromisoformat(value)
    except ValueError:
        return None
    return result if result.isoformat() == value else None

def _validate(weeks, owner_confirmed):
    if not isinstance(weeks, Mapping) or len(weeks) != 2:
        return None
    if any(_iso(start) is None for start in weeks):
        return None
    before, after = sorted(weeks)
    if (date.fromisoformat(after) - date.fromisoformat(before)).days != 7:
        return None

    documents, types, shops = {}, [], set()
    missing_shop = False
    for start in (before, after):
        by_doc = weeks[start]
        if not isinstance(by_doc, Mapping) or not by_doc:
            return None
        kinds = Counter()
        for doc, record in by_doc.items():
            if (not isinstance(doc, str) or not doc.strip() or doc in documents
                    or not isinstance(record, (tuple, list)) or len(record) != 4):
                return None
            row, line, shop, costs = record
            if (type(row) is not int or row < 1 or not isinstance(line, Mapping)
                    or not isinstance(costs, Mapping) or line.get("statement") != doc
                    or line.get("start") != start or _iso(line.get("end")) is None
                    or (date.fromisoformat(line["end"]) - date.fromisoformat(start)).days != 6
                    or line.get("kind") not in wb_weekly._KINDS.values()
                    or any(_cents(line.get(k)) is None for k in ("goods", "settlement"))):
                return None
            if shop is None:
                missing_shop = True
            elif (isinstance(shop, tuple) and len(shop) == 2 and shop[0] in ("shop", "cabinet")
                  and isinstance(shop[1], str) and re.fullmatch(r"[1-9]\d{0,31}", shop[1])):
                shops.add(shop)
            else:
                return None
            documents[doc] = record
            kinds[line["kind"]] += 1
        types.append(kinds)
    if types[0] != types[1] or len(shops) > 1 or (missing_shop and owner_confirmed is not True):
        return None
    return before, after, documents, not missing_shop

def _part(key, label, cents, refs, action):
    return dict(key=key, label=label, cents=str(cents), refs=refs, action=action)

def _output(key, title, scope, total, parts, note):
    return dict(key=key, title=title, scope=scope, total=str(total), parts=parts, note=note)

def _summary_refs(documents, column):
    return [f"Сводка WB № {doc}, {line['start']}/{line['end']}, строка {row}: {column}"
            for doc, (row, line, _, _) in sorted(documents.items())][:8]

def _round_half_away(value):
    return (-1 if value < 0 else 1) * int(abs(value) + Fraction(1, 2))

def _delivery_drivers(checks, documents, before, after, scope):
    if not isinstance(checks, Iterable):
        return None
    totals = {before: 0, after: 0}
    counts = dict(totals)
    refs = []
    seen = set()
    for check in checks:
        if not isinstance(check, Mapping):
            return None
        doc = check.get("document")
        if not isinstance(doc, str) or doc not in documents or doc in seen:
            return None
        row, line, _, costs = documents[doc]
        period = f"{line['start']}/{line['end']}"
        amount = _cents(costs.get(_DELIVERY))
        if (check.get("status") != "balanced" or check.get("period") != period
                or check.get("kind") != line["kind"] or type(check.get("summaryRow")) is not int
                or check["summaryRow"] != row or amount is None or amount < 0
                or _cents(check.get("expected")) != amount or _cents(check.get("actual")) != amount
                or _cents(check.get("residual")) != 0):
            return None
        locations = check.get("locations")
        if not isinstance(locations, (tuple, list)) or len(locations) != 3:
            return None
        sheet, hits, count = locations
        if (type(sheet) is not int or sheet < 1 or type(count) is not int or count < 1
                or not isinstance(hits, (list, tuple)) or len(hits) != min(5, count)
                or any(type(hit) is not int or hit < 1 for hit in hits)
                or len(set(hits)) != len(hits)):
            return None
        seen.add(doc)
        totals[line["start"]] += amount
        counts[line["start"]] += count
        rows = ", ".join(map(str, hits))
        refs.append((line["start"], doc, f"Детализация WB № {doc}, {period}, лист {sheet}, "
                     f"строки (выборка): {rows}; учтённых операций: {count}"))
    if seen != documents.keys():
        return None
    refs = [ref for _, _, ref in sorted(refs)][:8]

    n0, n1 = counts[before], counts[after]
    total = totals[after] - totals[before]
    volume = _round_half_away(Fraction((n1 - n0) * totals[before], n0))
    average = total - volume
    parts = [_part(key, label, cents, refs, action) for key, label, cents, action in (
        ("operation_count", "Изменение числа учтённых операций", volume,
         "Сверьте число операций доставки в детализациях обеих недель."),
        ("amount_per_operation", "Изменение средней суммы на операцию", average,
         "Сверьте состав начислений и сторно операций доставки."),
    ) if cents]
    if not parts:
        return None
    return _output("wb_delivery_drivers", "Изменение суммы сверенной доставки WB",
                   scope, total, parts,
                   f"Учтённые операции: {n0} → {n1}. Сначала меняется число операций при прежней "
                   "средней сумме. Этот вклад округлён до копейки; вклад средней суммы включает "
                   "поправку округления. "
                   "Операции не равны посылкам; средняя сумма не показывает тариф.")

MISC = "Прочие удержания/выплаты"

def summary_control(n, row, line, header):
    cols = {norm(v):c for c,v in header.items() if isinstance(v,str)}
    costs = {label: cell_money(row[cols[norm(label)]]) if row.get(cols.get(norm(label))) not in (None,"") else None
             for label in explain_wb._COSTS}
    try:
        costs[MISC] = cell_money(row.get(cols.get(norm(MISC))))
    except ReportError:
        costs[MISC] = None  # An optional amount is not proof of zero.
    return n,line,_wb_shop(_wb_shop_columns(header),row),costs

def delivery_controls(books, weekly, weeks, *, locations=False):
    expected = {key:value for docs in weeks.values() for key,value in docs.items()}
    if not expected:
        return []
    details = defaultdict(list)
    for book in books:
        if book in weekly:
            continue
        for sheet_no,sheet in enumerate(read_xlsx(book),1):
            report = wb.reconcile(sheet)
            if report is not None and report.scope in expected:
                details[report.scope].append((report,sheet,sheet_no))
    out = []
    for key, (n,line,shop,costs) in sorted(expected.items(),key=lambda x:(x[1][1]["start"],x[0])):
        span = line["start"]+"/"+line["end"]
        row = dict(document=key,kind=line["kind"],period=span,summaryRow=n,
                   status="missing",residual=None,expected=None,actual=None)
        if len(details[key]) > 1:
            row["status"] = "conflict"
        elif details[key]:
            r,sheet,sheet_no = details[key][0]
            head,cols = wb._header(sheet,(wb._TYPE,wb._REASON,wb._GOODS,wb._SKU))
            names = _wb_shop_columns(sheet.rows[head][1])
            shops = {_wb_shop(names,detail) for _,detail in sheet.rows[head+1:]
                     if any(v not in (None,"") for v in detail.values())}
            control = costs["Стоимость доставки"]
            _,count,known,net = next(x for x in r.operations if x[0]=="logistics")
            logistics = [(n, detail) for n, detail in sheet.rows[head+1:]
                         if wb._REASONS.get(norm(detail.get(cols[wb._REASON])))=="logistics"]
            kind_columns = _wb_logistics_kind_columns(sheet.rows[head][1])
            has_unverified_storno = any(_wb_unverified_storno(detail, kind_columns) for _,detail in logistics)
            fingerprints = {tuple(sorted((c,v) for c,v in detail.items() if v not in (None,"")))
                            for _, detail in logistics}
            # Identical native rows cannot prove two separate charges. Neither
            # drop one by guess nor let both close the reconciliation.
            ambiguous = len(fingerprints) != len(logistics)
            type_cols = [c for c,v in sheet.rows[head][1].items() if norm(v) == norm(wb._REPORT_TYPE)]
            printed_types = {norm(detail.get(c)) for _,detail in _body(sheet, head) for c in type_cols}
            if not shop or shops != {shop}:
                row["status"] = "store_unverified"
            elif (span != wb_weekly._detail_period(r,None) or r.total != Decimal(line["goods"])
                  or len(type_cols) != 1 or printed_types != {norm(line["kind"])}):
                row["status"] = "conflict"
            elif ambiguous:
                row.update(status="partial", duplicateOperations=True)
            elif (has_unverified_storno or control is None or control < 0 or r.uncovered_rows or not count or count != known
                  or "logistics" in r.missing_charge_columns):
                row["status"] = "partial"
            else:
                residual = control+net
                row.update(status="balanced" if not residual else "difference",
                           residual=f"{residual:.2f}",expected=f"{control:.2f}",actual=f"{-net:.2f}")
                if locations:
                    hits = [n for n,_ in logistics]
                    row["locations"] = (sheet_no,hits[:5] if len(hits)==count else [],count)
                    if not residual and len(hits) == count:
                        if buckets := _delivery_direction_totals(sheet.rows[head][1], logistics, kind_columns, control):
                            row["deliveryDirections"] = buckets
        out.append(row)
    return out

def _wb_logistics_kind_columns(header):
    return tuple(c for c,v in header.items() if norm(v) in wb._DELIVERY_DIRECTION_HEADERS)


def _delivery_direction_totals(header, logistics, kind_columns, control):
    # Called only after the whole report has reconciled; classify each proven
    # expense once. A missing, unfamiliar or ambiguous field is not a direction.
    shipping = [col for col, value in header.items() if wb._CHARGE_COLUMNS.get(norm(value)) == "logistics"]
    if len(shipping) != 1:
        return None
    direction_col = kind_columns[0] if len(kind_columns) == 1 else None
    buckets = {kind: {"cents": 0, "count": 0, "rows": []} for kind in _DIRECTION_BUCKETS}
    for number, line in logistics:
        cents = _cents(cell_money(line.get(shipping[0])))
        if cents is None or cents < 0:
            return None
        key = wb._DELIVERY_DIRECTIONS.get(norm(line.get(direction_col)), "unknown")
        bucket = buckets[key]
        bucket["cents"] += cents
        bucket["count"] += 1
        if len(bucket["rows"]) < 5:
            bucket["rows"].append(number)
    return buckets if sum(part["cents"] for part in buckets.values()) == _cents(control) else None

def _wb_unverified_storno(row, kind_columns):
    return any(re.search(r"\bсторно\b",norm(row.get(c))) for c in kind_columns)

def _body(sheet, head):
    return [(n, row) for n, row in sheet.rows[head + 1:] if any(v not in (None, "") for v in row.values())]

def _period(start, end):
    return f"{start:%d.%m.%Y}–{end:%d.%m.%Y}"

def _statements(summaries, *, read_book=read_xlsx):
    explain_wb._documents(summaries, read_book=read_book)
    statements = {}
    for book in summaries:
        for sheet in read_book(book):
            lines = wb_weekly.statement_lines(sheet)
            if not lines:
                continue
            head, cols = wb._header(sheet, wb_weekly._BASE)
            shops = _wb_shop_columns(sheet.rows[head][1])
            for line, (_, row) in zip(lines, _body(sheet, head), strict=True):
                doc = line["statement"]
                if doc in statements:
                    raise ReportError("Повтор номера отчёта WB.")
                start, end = (date.fromisoformat(line[key]) for key in ("start", "end"))
                statements[doc] = (start, end, line["kind"], cell_money(row[cols[wb._CONTROL]]), _wb_shop(shops, row))
    return statements

def _match(sheet, detail, statement):
    start, end, kind, goods, shop = statement
    if kind != "Основной" or not shop or detail.total != goods:
        return None
    if wb_weekly._detail_period(detail, None) != f"{start}/{end}":
        return None
    head, cols = wb._header(sheet, _GOODS)
    header = sheet.rows[head][1]
    report_kind = _column(header, "тип отчета")
    shops = _wb_shop_columns(header)
    rows = _body(sheet, head)
    if report_kind is None or {norm(row.get(report_kind)) for _, row in rows} != {norm(kind)}:
        return None
    if {_wb_shop(shops, row) for _, row in rows} - {None} != {shop}:
        return None
    return cols, _column(header, "srid"), rows

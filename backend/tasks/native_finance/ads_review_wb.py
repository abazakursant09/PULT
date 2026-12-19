"""Local WB ads review over the selected weekly controls and parsed detail sheets."""

from collections import defaultdict
from datetime import date
import re

from .wb_evidence import _cents, _validate
from .logistics_growth_wb import _rubles, _span
from .sku_movement_adapters import _wb_shop, _wb_shop_columns
from . import wb, wb_weekly
from .model import identifier, norm
from .xlsx import ReportError


_ARTICLE = "ВБ.Продвижение"
_ARTICLE_COLUMNS = {"виды логистики, штрафов и корректировок", "виды логистики, штрафов и доплат"}
_WITHHOLDINGS = {"удержание", "удержания"}
_NEEDED = ("Нужна нативная XLSX-детализация недельного отчёта WB того же магазина: "
           "номер, тип и точные даты отчёта, суммы в рублях в колонке «Удержания» "
           "и явная статья «ВБ.Продвижение» по операциям начисления и относимого сторно.")
_NOTE = "Только явно подтверждённая статья WB после сторно. Прочие удержания и выплаты не считаются рекламой."


def _column(header, labels):
    matches = [col for col, value in header.items() if norm(value) in labels]
    return matches[0] if len(matches) == 1 else None


def _detail_net(sheet, table, report, control):
    """Return exact kopecks, row locations and whether coverage is unambiguous."""
    head, cols = table
    _, line, shop, _ = control
    header = sheet.rows[head][1]
    kind_col = _column(header, {norm(wb._REPORT_TYPE)})
    article_col = _column(header, _ARTICLE_COLUMNS)
    amount_col = _column(header, {"удержания"})
    currency_col = _column(header, {"валюта"})
    op_col = _column(header, {"номер операции"})
    if not all((kind_col, article_col, amount_col, currency_col)):
        return None

    body = [(n, row) for n, row in sheet.rows[head+1:]
            if any(val not in (None, "") for val in row.values())]
    shop_cols = _wb_shop_columns(header)
    if (shop is None or {_wb_shop(shop_cols, row) for _, row in body} != {shop}
            or {norm(row.get(kind_col)) for _, row in body} != {norm(line["kind"])}
            or wb_weekly._detail_period(report, None) != f"{line['start']}/{line['end']}"
            or _cents(report.total) != _cents(line["goods"])):
        return None

    seen_ops, seen_amounts, unnamed_amounts = set(), set(), set()
    net, rows, complete = 0, [], True
    for n, row in body:
        reason = norm(row.get(cols[wb._REASON]))
        value = row.get(amount_col)
        if isinstance(value, str):
            value = value.replace("\u00a0", "").replace("\u202f", "").replace(",", ".")
        cents = _cents(value)
        article = norm(row.get(article_col))
        if article != norm(_ARTICLE):
            if norm(_ARTICLE) in article:
                return None  # Possible related correction with an unverified label.
            if reason in _WITHHOLDINGS or (value not in (None, "") and cents != 0):
                # Other withholdings may hide ad spend; don't compare coverage.
                complete = False
            continue
        if (reason not in _WITHHOLDINGS or norm(row.get(cols[wb._TYPE]))
                or cents is None or n in rows):
            return None
        raw_op = row.get(op_col)
        if raw_op in (None, ""):
            if cents in seen_amounts:
                return None
            unnamed_amounts.add(cents)
        else:
            op = identifier(raw_op)
            if op in seen_ops or cents in unnamed_amounts:
                return None
            seen_ops.add(op)
        seen_amounts.add(cents)
        net += cents  # Native «Удержания»: positive debit, negative credit.
        rows.append(n)
    return (net, rows, complete) if rows else None


def _read_details(sheets, documents):
    matched = defaultdict(list)
    for sheet_no, sheet in enumerate(sheets, 1):
        try:
            table = wb._header(sheet, (wb._TYPE, wb._REASON, wb._GOODS, wb._SKU))
            if table is None:
                continue  # Including weekly summaries; never add a statement total.
            report = wb.reconcile(sheet)
            if report is not None and report.scope in documents:
                matched[report.scope].append((sheet_no, sheet, table, report))
        except ReportError:
            # A rejected native table may compete with a valid copy. Don't pick
            # a winner from a batch we cannot bind unambiguously to documents.
            return {}
    found = {}
    for doc, matches in matched.items():
        if len(matches) != 1:
            continue
        sheet_no, sheet, table, report = matches[0]
        try:
            checked = _detail_net(sheet, table, report, documents[doc])
        except ReportError:
            continue
        if checked is not None:
            found[doc] = (sheet_no, *checked)
    return found


def _refs(doc, control, result):
    row, line, _, _ = control
    _, _, hits, _ = result
    sample = ", ".join(map(str, hits[:5]))
    if len(hits) > 5:
        sample += f" и ещё {len(hits) - 5}"
    span = _span(line)
    return [f"Недельная сводка WB № {doc} · {line['kind']} · {span}, строка {row}",
            f"Детализация WB № {doc} · {span}, строки {sample}: «{_ARTICLE}»"]


def wb_ads_review(controls, detail_sheets=(), *, summary_owner_confirmed=False) -> dict:
    """`_wb`'s selected summary controls and a flat iterable of parsed native Sheets.

    The sheets must be complete, unfiltered originals, not manually selected
    operation rows. Owner confirmation applies only to the summary selection;
    amounts always require a matching explicit shop/cabinet in both forms.
    No attribution/retained fields: this seam has no linked campaign, SKU and
    return-cutoff evidence. See PILOT-AD-SPEND.md for the evidence distinction.
    """
    out = dict(period=None, note=_NOTE, emptyAction=_NEEDED, rows=[])
    pair = _validate(controls, summary_owner_confirmed)
    if pair is None:
        out["note"] += " Данные отсутствуют: не подтверждены две выбранные соседние недели WB."
        return out
    before, after, documents, _ = pair
    if any(not re.fullmatch(r"[1-9][0-9]{0,14}", doc) for doc in documents):
        return out
    line = next(iter(controls[after].values()))[1]
    if date.fromisoformat(line["end"]) >= date.today():
        out["note"] += " Данные отсутствуют: последняя неделя ещё не закрыта."
        return out
    out["period"] = _span(line)
    details = _read_details(detail_sheets, documents)
    outstanding = {doc for doc in documents if doc not in details or not details[doc][-1]}
    earlier, later = ({kind: [doc for doc, (_, line, _, _) in controls[start].items()
                              if line["kind"] == kind]
                       for kind in sorted({record[1]["kind"] for record in controls[start].values()})}
                      for start in (before, after))
    for kind, docs in later.items():
        if len(docs) != 1:
            outstanding.update(docs + earlier[kind])
            continue  # Multiple statements of one type may overlap.
        doc, = docs
        if doc not in details:
            continue
        detail = details[doc]
        row = dict(label=f"{_ARTICLE} · {kind}", spent=_rubles(detail[1]),
                   refs=_refs(doc, documents[doc], detail),
                   action="Сверьте начисления и сторно этой статьи в детализации WB.")
        if not detail[-1]:
            row["note"] = "Нетто только по явно названным строкам; прочие операции не классифицированы."
        if len(earlier[kind]) == 1:
            prior, = earlier[kind]
            if doc not in outstanding and prior not in outstanding:
                row["previous"] = _rubles(details[prior][1])
                row["refs"] += _refs(prior, documents[prior], details[prior])
        out["rows"].append(row)

    if not out["rows"] or outstanding:
        status = "Частично подтверждено" if out["rows"] else "Подтверждённый расход отсутствует"
        out["note"] += f" {status}; неизвестная сумма не равна нулю."
        if outstanding:
            targets = "; ".join(f"№ {doc} · {documents[doc][1]['kind']} · {_span(documents[doc][1])}"
                                for doc in sorted(outstanding, key=lambda d: (documents[d][1]["start"], d)))
            out["emptyAction"] += f" Проверьте отчёты: {targets}."
    else:
        out["emptyAction"] = "Сверьте начисления и сторно в указанных отчётах WB."
    return out

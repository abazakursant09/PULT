"""Bound-store WB goods realization, not a SKU settlement or a profit calculation."""

from collections import defaultdict
from datetime import date, timedelta
import re

from . import explain_wb, wb, wb_weekly
from .model import ZERO, identifier, money, norm
from .sku_movement_adapters import _column, _loc, _wb_shop, _wb_shop_columns
from .xlsx import ReportError


_GOODS = (wb._TYPE, wb._REASON, wb._GOODS, wb._SKU)
_LABEL = "К перечислению за товар после комиссии WB и возвратов, до отдельных расходов"
_EXPENSES = ("Итог площадки по SKU не рассчитан: формы не подтверждают полное распределение "
             "логистики, хранения, штрафов и прочих удержаний по товарам. Комиссия уже учтена.")
_RETURN = "В сверенном периоде есть возврат SKU; остаток проданных единиц не подтверждён."
_QUANTITY = "В сверенных детализациях нет однозначного количества всех продаж SKU."
_OPERATIONS = "В детализациях есть операции с неясным влиянием на количество товара."


def _failure(note):
    return {"period": None, "rows": [], "note": note}


def _body(sheet, head):
    return [(n, row) for n, row in sheet.rows[head + 1:] if any(v not in (None, "") for v in row.values())]


def _check_shop(sheet, head, body, store):
    # Binding belongs to the caller. A contradictory explicit shop is still a veto,
    # while a cabinet ID neither verifies nor replaces the independently bound shop.
    columns = [column for column in _wb_shop_columns(sheet.rows[head][1]) if column[1] == "shop"]
    if any((shop := _wb_shop(columns, row)) and shop[1] != str(store) for _, row in body):
        raise ReportError("ID магазина в отчёте WB не совпал с подтверждённым магазином.")


def _detail_kind(sheet, head, body):
    col = _column(sheet.rows[head][1], "тип отчета")
    kinds = {norm(row[col]) for _, row in body if col in row and row[col] not in (None, "")}
    for _, row in sheet.rows[:head]:
        cells = [(c, v) for c, v in sorted(row.items()) if v not in (None, "")]
        if cells and norm(cells[0][1]).removesuffix(":") == "тип отчета":
            if len(cells) != 2 or cells[0][0] + 1 != cells[1][0]:
                raise ReportError("Неоднозначный тип отчёта в детализации WB.")
            kinds.add(norm(cells[1][1]))
    return next(iter(kinds)) if len(kinds) == 1 else None


def _read_documents(books, store):
    summaries, details = {}, {}
    for sheets in books.values():
        for sheet in sheets:
            summary = wb.reconcile_summary(sheet)
            if summary is not None:
                lines = wb_weekly.statement_lines(sheet)
                if not lines:
                    raise ReportError("Для SKU нужна сводка WB с точными датами и типами отчётов.")
                head, _ = wb._header(sheet, wb_weekly._BASE)
                _check_shop(sheet, head, _body(sheet, head), store)
                controls = {doc: total for _, doc, total in summary.evidence}
                for line in lines:
                    doc = line["statement"]
                    if doc in summaries:
                        raise ReportError(f"Повтор номера в сводках WB: № {doc}.")
                    summaries[doc] = (line["start"], line["end"], norm(line["kind"]), controls[doc])
                continue
            detail = wb._parse_detail(sheet, require_goods=False)
            if detail is None:
                continue
            doc = detail.scope
            if not doc or doc in details:
                raise ReportError("В детализациях WB нет однозначного номера отчёта или номер повторяется.")
            head, cols = wb._header(sheet, _GOODS)
            body = _body(sheet, head)
            _check_shop(sheet, head, body, store)
            currency = _column(sheet.rows[head][1], "валюта")
            if any(row.get(currency) not in (None, "") and norm(row[currency]) not in wb._RUB for _, row in body):
                raise ReportError(f"В детализации WB № {doc} указана валюта, отличная от рублей.")
            details[doc] = (detail, sheet, head, cols, body)
    return summaries, details


def _scope(summaries, details):
    for doc, (detail, sheet, head, _, body) in details.items():
        if doc not in summaries:
            raise ReportError(f"В сводке WB нет отчёта № {doc} для этой детализации.")
        start, end, kind, goods = summaries[doc]
        if (wb_weekly._detail_period(detail, None) != f"{start}/{end}"
                or _detail_kind(sheet, head, body) != kind or detail.total != goods):
            raise ReportError(f"Детализация WB № {doc} не совпала со сводкой по типу, точным датам или сумме за товар.")

    # Detail inputs select the period. Every summary document intersecting it must
    # be covered (including buyout reports); historical summary lines do not select it.
    start = min(summaries[doc][0] for doc in details)
    end = max(summaries[doc][1] for doc in details)
    missing = [doc for doc, (a, b, _, _) in summaries.items() if a <= end and start <= b and doc not in details]
    if missing:
        raise ReportError("Не хватает детализаций WB: " + ", ".join(f"№ {doc}" for doc in sorted(missing)) + ".")

    spans = defaultdict(set)
    for doc in details:
        a, b, kind, _ = summaries[doc]
        if kind in spans[a, b]:
            raise ReportError("В периоде WB есть несколько отчётов одного типа за одинаковые даты.")
        spans[a, b].add(kind)
    ordered = sorted(spans)
    if any((date.fromisoformat(c) - date.fromisoformat(b)) != timedelta(days=1)
           for (_, b), (c, _) in zip(ordered, ordered[1:])):
        raise ReportError("В выбранном периоде WB есть пропуск или пересечение отчётных интервалов.")
    return f"{start}/{end}"


def _positive_quantity(value):
    try:
        count = identifier(value)
    except ReportError:
        return None
    return int(count) if re.fullmatch(r"[1-9][0-9]{0,8}", count) else None


def _rows(details):
    totals = defaultdict(lambda: ZERO)
    sales = defaultdict(lambda: ZERO)
    returns = defaultdict(lambda: ZERO)
    units = defaultdict(int)
    refs = defaultdict(lambda: defaultdict(list))
    blockers = defaultdict(set)
    uncertain = False
    for doc, (_, sheet, head, cols, body) in sorted(details.items()):
        quantity = _column(sheet.rows[head][1], "количество")
        seen = set()
        for n, row in body:
            reason = norm(row.get(cols[wb._REASON]))
            if reason not in {"продажа", "возврат"}:
                # Unknown (including zero-goods) corrections cannot prove unit counts.
                uncertain |= (bool(norm(row.get(cols[wb._TYPE])))
                              or wb._REASONS.get(reason) not in {"logistics", "withholdings"})
                continue
            sku = identifier(row.get(cols[wb._SKU]))
            if not re.fullmatch(r"[1-9][0-9]{0,19}", sku):
                raise ReportError(f"Детализация WB № {doc}: продажа или возврат без однозначного SKU.")
            signature = tuple(sorted(row.items()))
            if signature in seen:
                raise ReportError(f"Детализация WB № {doc}: повтор строки продажи или возврата.")
            seen.add(signature)
            amount = money(row[cols[wb._GOODS]])
            (sales if reason == "продажа" else returns)[sku] += amount
            totals[sku] += amount if reason == "продажа" else -amount
            refs[sku][doc].append(n)
            if reason == "возврат":
                blockers[sku].add(_RETURN)
            elif (count := _positive_quantity(row.get(quantity))) is not None:
                units[sku] += count
            else:
                blockers[sku].add(_QUANTITY)

    rows = []
    for sku, amount in sorted(totals.items()):
        if uncertain:
            blockers[sku].add(_OPERATIONS)
        missing = sorted(blockers[sku])
        row = dict(sku=sku, realization=explain_wb._rub(amount) + " ₽",
                   realizationLabel=_LABEL, refs=[_loc(f"Детализация WB № {doc}", nums)
                                                 for doc, nums in refs[sku].items()],
                   missing=[_EXPENSES, *missing])
        if not uncertain:
            row["realizationParts"] = {
                "sales": explain_wb._rub(sales[sku]) + " ₽", "returns": explain_wb._rub(returns[sku]) + " ₽",
            }
        if not missing and units[sku] > 0:
            row["retainedUnits"] = units[sku]
        else:
            row["costBlocked"] = " ".join(missing or [_QUANTITY])
        rows.append(row)
    return rows


def build(books, store):
    """Project parsed WB workbooks only after the caller has independently bound the store."""
    if not store:
        return _failure("Для расчёта по SKU нужен независимо подтверждённый магазин WB.")
    try:
        summaries, details = _read_documents(books, store)
        if not summaries:
            return _failure("Нужна недельная сводка WB для независимой сверки детализаций.")
        if not details:
            docs = ", ".join(f"№ {doc}" for doc in sorted(summaries))
            return _failure("В сводке WB нет сумм по SKU. Нужны детализации: " + docs + ".")
        span = _scope(summaries, details)
        rows = _rows(details)
    except ReportError as exc:
        return _failure(str(exc))
    return {"period": span, "rows": rows, "note": _EXPENSES}

"""Local comparison of WB weekly statements, not an operations or bank reconciliation."""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from . import wb, wb_weekly
from .model import ZERO, identifier, money, norm
from .xlsx import MAX_BYTES, ReportError, read_xlsx


# Positive values in these columns are costs. Never infer the sign of a correction,
# subtract an included discount, or choose columns just because their totals fit.
_COSTS = ("Стоимость доставки", "Стоимость хранения", "Стоимость обработки товара", "Общая сумма штрафов")
_OWNER = {"юридическое лицо", "юридическое лицо продавца", "юл", "наименование юридического лица",
          "продавец", "организация", "инн", "инн продавца", "id магазина", "id кабинета", "id продавца"}
_INFO = {"дата формирования", "согласованная скидка", "в том числе компенсация скидки по программе лояльности"}
_WRONG = "Для разбора нужны расширенные недельные сводки WB в рублях."
_NO_PAIR = "Нет двух соседних завершённых недель Пн–Вс с одинаковым количеством документов каждого типа."


@dataclass(frozen=True)
class _Doc:
    owner: tuple  # grouping only; never rendered
    start: int
    end: int
    kind: str
    sales: Decimal
    goods: Decimal
    pay: Decimal
    costs: dict[str, Decimal | None]
    extras: tuple   # private; retain unmodelled fields to detect conflicting copies
    uncertain: bool


def _zero(value):
    try:
        return money(value) == ZERO
    except ReportError:
        return False  # Unknown text / blank is not a proven zero.


def _documents(books, *, read_book=read_xlsx):
    docs = {}
    for book_index, raw in enumerate(dict.fromkeys(books)):  # Identical uploaded copies count once.
        found = False
        for sheet_index, sheet in enumerate(read_book(raw)):
            if not sheet.rows:
                continue
            if wb.reconcile_summary(sheet) is None or not (lines := wb_weekly.statement_lines(sheet)):
                raise ReportError(_WRONG)
            found = True
            head, base = wb._header(sheet, (*wb_weekly._BASE, wb_weekly._START, wb_weekly._END,
                                            wb_weekly._SALES, wb_weekly._SETTLEMENT, wb_weekly._CURRENCY))
            names = {c: norm(v) for c, v in sheet.rows[head][1].items()}
            if len(set(names.values()) - {""}) != sum(bool(n) for n in names.values()):
                raise ReportError("В сводке WB повторяются заголовки колонок.")
            owner_cols = {c:n for c,n in names.items() if n in _OWNER}
            cost_cols = {c:k for c,n in names.items() for k in _COSTS if n == norm(k)}
            other_cols = set(names) - set(base.values()) - owner_cols.keys() - cost_cols.keys()
            body = (r for _,r in sheet.rows[head+1:] if any(v not in (None, "") for v in r.values()))
            for line, row in zip(lines, body, strict=True):
                owner = (tuple(sorted((n, identifier(row.get(c))) for c,n in owner_cols.items()))
                         if owner_cols else (book_index, sheet_index))
                costs = {k: money(row[c]) if row.get(c) not in (None, "") else None for c,k in cost_cols.items()}
                # A populated column beyond the printed headers is also unclassified.
                other = other_cols | (row.keys() - names.keys())
                extras = tuple(sorted(((names.get(c) or f"#{c}", row.get(c)) for c in other), key=lambda x:x[0]))
                uncertain = any(n.replace(",", "") not in _INFO and not _zero(v) for n,v in extras)
                doc = _Doc(owner, date.fromisoformat(line["start"]).toordinal(), date.fromisoformat(line["end"]).toordinal(),
                           line["kind"], Decimal(line["sales"]), Decimal(line["goods"]), Decimal(line["settlement"]),
                           costs, extras, uncertain)
                if docs.setdefault(line["statement"], doc) != doc:
                    raise ReportError("Две сводки содержат разные данные одного документа WB.")
        if not found:
            raise ReportError(_WRONG)
    return docs.values()


def _pairs(docs, today):
    weeks, partials = defaultdict(list), []
    for doc in docs:
        if date.fromordinal(doc.start).weekday() == 0 and doc.end == doc.start + 6 and doc.end < today:
            weeks[doc.start].append(doc)
        else:
            partials.append((doc.start, doc.end))
    # Do not silently drop a short document overlapping an otherwise full week.
    partials.sort()
    cursor, eligible = 0, {}
    for start, rows in sorted(weeks.items()):
        while cursor < len(partials) and partials[cursor][1] < start:
            cursor += 1
        if cursor == len(partials) or partials[cursor][0] > start + 6:
            eligible[start] = Counter(r.kind for r in rows), sum(r.pay for r in rows)
    for a,(mix,pay) in eligible.items():
        if a+7 in eligible and eligible[a+7][0] == mix:
            yield abs(eligible[a+7][1]-pay), a, weeks[a], weeks[a+7]


def _choose(docs):
    sellers = defaultdict(list)
    for doc in docs:
        sellers[doc.owner].append(doc)
    today = date.today().toordinal()
    candidates = [p for rows in sellers.values() for p in _pairs(rows, today)]
    if not candidates:
        raise ReportError(_NO_PAIR)
    best = max(p[:2] for p in candidates)  # largest absolute change, then latest period
    winners = [p for p in candidates if p[:2] == best]
    if len(winners) != 1:
        raise ReportError("Одинаковый максимум за те же недели у разных продавцов. Выберите сводку одного продавца.")
    _, a, left, right = winners[0]
    return a, left, right, len(candidates)


def _rub(value, signed=False):
    s = format(value or ZERO, ",.2f").replace(",", " ").replace(".", ",").replace("-", "−")
    return "+" + s if signed and value > 0 else s


def _span(start):
    return f"{date.fromordinal(start):%d.%m.%Y}–{date.fromordinal(start+6):%d.%m.%Y}"


def comparison_snapshot(books):
    """Same seller and matched completed weeks, using the existing WB selector."""
    start, left, right, _ = _choose(_documents(books))

    def totals(rows, field):
        return sum((getattr(row, field) for row in rows), ZERO)

    def pair(field):
        return totals(left, field), totals(right, field)

    costs = {label: (sum((r.costs[label] for r in left), ZERO),
                     sum((r.costs[label] for r in right), ZERO))
             for label in _COSTS if all(r.costs.get(label) is not None and r.costs[label] >= 0
                                       for r in left + right)}
    return _span(start), _span(start + 7), pair("sales"), pair("goods"), pair("pay"), costs


def explain(books: list[bytes]) -> str:
    """Compare within a seller's original weekly summaries. No file IO, API, ledger or raw identifiers."""
    if (not isinstance(books, list) or not 1 <= len(books) <= 32 or any(not isinstance(b, bytes) for b in books)
            or sum(map(len, books)) > 4 * MAX_BYTES):
        raise ReportError("Нужны от 1 до 32 исходных книг XLSX, не более 40 МБ вместе.")
    start, left, right, count = _choose(_documents(books))
    rows = left + right
    present = {k for r in rows for k in r.costs}
    known = [k for k in _COSTS if k in present and all(r.costs.get(k) is not None and r.costs[k] >= 0 for r in rows)]
    def residual(r):
        return r.goods - r.pay - sum((r.costs[k] for k in known), ZERO)

    def change(fn, a=left, b=right):
        return sum(map(fn,b), ZERO) - sum(map(fn,a), ZERO)

    def movement(title, a, b):
        return f"{title}: {_rub(a)} → {_rub(b)} ₽; изменение {_rub(b-a, True)} ₽"

    out = [f"WB: {_span(start)} → {_span(start+7)}.",
           "Периоды включительно, с понедельника по воскресенье. Разных продавцов не складываем; без реквизита продавца сравниваем только внутри одного листа.",
           f"Сопоставимых пар: {count}. Выбрано наибольшее по модулю изменение «Итого к оплате»; при равенстве — более поздняя пара."]
    for title, field in (("Итого к оплате","pay"), ("К перечислению за товар","goods"), ("Продажа","sales")):
        out.append(movement(title, sum(getattr(r,field) for r in left), sum(getattr(r,field) for r in right)))
    gap = lambda r: r.goods - r.pay
    out += ["", movement("Разница «за товар» минус «к оплате»", sum(map(gap,left)), sum(map(gap,right)))]
    for k in known:
        a, b = (sum(r.costs[k] for r in week) for week in (left,right))
        out.append(movement(k, a, b) + f"; вклад в изменение оплаты {_rub(a-b, True)} ₽.")
    if not known:
        out.append("Нет сопоставимой статьи расходов с явно указанными суммами во всех документах.")
    for k in sorted(present - set(known)):
        out.append(f"{k}: не включена — нет суммы во всех документах либо знак требует отдельной проверки.")
    remaining = change(residual)
    out += [f"Объяснено статьями в изменении разницы: {_rub(change(gap)-remaining, True)} ₽.",
            f"Остаток по неделям: {_rub(sum(map(residual,left)))} → {_rub(sum(map(residual,right)))} ₽.",
            f"Необъяснённый остаток изменения: {_rub(remaining, True)} ₽ (изменение разницы минус изменение учтённых расходов).",
            "", "По типам документов (разрез тех же сумм, не прибавлять повторно):"]
    for kind in sorted({r.kind for r in rows}):
        a, b = ([r for r in week if r.kind == kind] for week in (left,right))
        parts = [f"{k}: {_rub(change(lambda r:r.costs[k], a, b), True)} ₽" for k in known]
        out.append(f"{kind} — в каждой неделе документов: {len(a)}; изменение оплаты {_rub(change(lambda r:r.pay,a,b), True)} ₽; "
                   + "; ".join([*parts, f"остаток изменения {_rub(change(residual,a,b), True)} ₽."]))
    misses = [v for r in rows if (v := residual(r))]
    out.append(f"Ненулевых остатков по документам: {len(misses)} из {len(rows)}; по модулю: {_rub(sum(map(abs,misses), ZERO))} ₽.")
    if misses or not known or present != set(known) or any(r.uncertain for r in rows):
        out.append("Частично: не все составляющие объяснены. Нулевое изменение остатка не исключает встречных расхождений.")
    if any(r.uncertain for r in rows):
        out.append("В сводке есть дополнительные поля с ненулевым или неясным значением. Их вклад не определялся по совпадению итогов.")
    out.append("Это арифметика колонок сводки, не банковская выплата. Без детализации операций нельзя установить тариф, количество отправлений или причину изменения.")
    return "\n".join(out)

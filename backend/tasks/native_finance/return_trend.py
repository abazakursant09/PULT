"""Classify source-proven cases, not the number of accounting rows."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from .financial_rules import Z, money
from .return_reasons import Reason, summarize


@dataclass(frozen=True)
class ReturnEvent:
    sku: str
    identity: tuple
    cohort: tuple
    period: str
    refund: Decimal
    ref: str
    reason: Reason | None = None
    day: date | None = None


@dataclass(frozen=True)
class ReturnExpense:
    event: ReturnEvent
    booked: str
    amount: Decimal
    ref: str
    day: date | None = None


@dataclass(frozen=True)
class Window:
    period: str
    basis: str
    events: tuple = ()
    expenses: tuple = ()
    blocked: frozenset = frozenset()
    complete: bool = True


def emit(sink, period, basis, events=(), expenses=(), blocked=(), complete=True):
    if sink is not None and period:
        sink.append(Window(period, basis, tuple(events), tuple(expenses), frozenset(blocked), complete))


def _bounds(window):
    period = window.period
    if "/" in period:
        return tuple(map(date.fromisoformat, period.split("/")))
    start = date.fromisoformat(period + "-01")
    next_month = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
    return start, next_month - timedelta(days=1)


def _comparable(windows):
    if not windows or any(not w.complete or not w.basis for w in windows) or len({w.basis for w in windows}) != 1:
        return False
    spans = [_bounds(w) for w in windows]
    return (all(end < date.today() and ("/" not in w.period or
                (start.weekday() == 0 and end - start == timedelta(days=6)))
                for w, (start, end) in zip(windows, spans, strict=True))
            and all(a_end + timedelta(days=1) == b_start for (_, a_end), (b_start, _) in zip(spans, spans[1:])))


def project(windows, *, action, refund_label, case_label):
    windows = sorted(windows, key=lambda w: w.period)
    periods = [w.period for w in windows]
    result = dict(period=" · ".join(periods), rows=[], action=action,
                  note=f"Считаем {case_label}, а не строки начислений и не единицы товара. "
                  "Рубли — подтверждённая обратная логистика после связанных корректировок, не прибыль. "
                  "Долю возвратов без сопоставимой группы выкупов и причину возврата из суммы не выводим.")
    if not windows:
        return result
    comparable = _comparable(windows)
    blocked = set().union(*(w.blocked for w in windows))
    facts, costs = defaultdict(dict), defaultdict(list)
    for window in windows:
        for event in window.events:
            if event.identity in facts[event.sku]:
                blocked.add(event.sku)
            else:
                facts[event.sku][event.identity] = event
        for expense in window.expenses:
            costs[expense.event.sku, expense.event.identity].append(expense)
    for sku in sorted(facts.keys() | (blocked - {None})):
        entries = list(facts[sku].values())
        refs = list(dict.fromkeys([e.ref for e in entries] +
                                   [x.ref for e in entries for x in costs[sku, e.identity]]))
        unknown = dict(sku=sku, status="unknown", refs=refs,
                       action=action if comparable else "Добавьте соседние закрытые периоды с одной базой дат. " + action)
        coverage = [(e, costs[sku, e.identity]) for e in entries if e.period in periods]
        if (not comparable or None in blocked or sku in blocked or not coverage
                or any(not charges for _, charges in coverage)):
            result["rows"].append(unknown)
            continue
        net = [(event, charges, sum((x.amount for x in charges), Z)) for event, charges in coverage]
        if any(value < Z for _, _, value in net):
            result["rows"].append(unknown)
            continue
        by_period, booked = defaultdict(lambda: [0, Z]), defaultdict(lambda: Z)
        for event, charges, value in net:
            by_period[event.period][0] += 1
            by_period[event.period][1] += value
            for charge in charges:
                booked[charge.booked] += charge.amount
        period_count = len(by_period)
        count = len(net)
        cohorts = len({event.cohort for event, _, _ in net})
        sales_by_period = defaultdict(set)
        for event, _, _ in net:
            sales_by_period[event.period].add(event.cohort)
        repeat = any(sales_by_period[a] and sales_by_period[b]
                     and len(sales_by_period[a] | sales_by_period[b]) >= 2 for a, b in zip(periods, periods[1:]))
        status = "recurring" if repeat else "isolated" if count == 1 else "cluster" if period_count == 1 else "same-sale"
        peak, charges, peak_amount = min(net, key=lambda row: (-row[2], row[0].period, row[0].ref))
        first = next((x.ref for x in charges if x.amount > Z), charges[0].ref)
        total = sum((x[2] for x in net), Z)
        result["rows"].append(dict(
            sku=sku, status=status, refs=refs, count=count, cohorts=cohorts, cost=money(total),
            peak=money(peak_amount), refund=money(sum((item[0].refund for item in net), Z)), refundLabel=refund_label,
            periods=[dict(period=p, count=by_period[p][0], cost=money(by_period[p][1])) for p in periods],
            booked=[dict(period=p, cost=money(value)) for p, value in sorted(booked.items())],
            action=(("Сначала сверьте самый дорогой случай и сравните вид начисления с другой продажей: " if repeat
                     else "Сначала сверьте начисление и исходный возврат: ") +
                    f"{first}; {peak.ref}. В следующем сопоставимом отчёте сравните число случаев и расход по SKU.")))
    result["rows"].sort(key=lambda row: ("cost" not in row,
                                         -Decimal("".join(row["cost"].removesuffix("₽").split()).replace(",", "."))
                                         if "cost" in row else Z, row["sku"]))
    if any(facts.values()):
        result["reasons"] = summarize(windows, facts, costs, blocked, comparable, _bounds, action=action)
    return result

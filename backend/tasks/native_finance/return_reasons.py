"""Use explicit return reasons and a fixed observation window; never infer causal effect."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from hashlib import sha256
import json
import re

from .financial_rules import Z, money
from .model import identifier, norm
from .xlsx import ReportError


_HORIZON = 7  # booking on the return day through day + 6, inclusive
_MISSING = {"", "-", "—", "нет", "не указано", "неизвестно", "n/a", "null", "0"}


@dataclass(frozen=True)
class Reason:
    code: str | None
    title: str | None
    ref: str

    @property
    def key(self):
        return self.code, self.title


def source_column(header, label):
    matches = [c for c, value in header.items() if norm(value) == norm(label)]
    return matches[0] if len(matches) == 1 else None


def reason_cells(header, row, ref, *, label="Причина возврата", code="Код причины возврата"):
    values = []
    for field in (code, label):
        cols = [c for c, value in header.items() if norm(value) == norm(field)]
        if len(cols) > 1:
            return None
        try:
            value = identifier(row.get(cols[0])) if cols else None
        except ReportError:
            value = None
        values.append(value if value and norm(value) not in _MISSING else None)
    if not any(values):
        return None
    return Reason(*values, ref)


def exact_day(raw):
    if isinstance(raw, date):
        raw = raw.isoformat()
    if isinstance(raw, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", raw):
        try:
            return date.fromisoformat(raw)
        except ValueError:
            pass
    return None


def _label(key):
    code, title = key or (None, None)
    return f"{title} · код {code}" if title and code else title or (f"Код {code}" if code else "Причина не подтверждена")


def summarize(windows, facts, costs, blocked, comparable, bounds, *, action):
    periods = [w.period for w in windows]
    spans = dict(zip(periods, map(bounds, windows), strict=True))
    out = dict(rows=[], windows=[dict(period=w.period, start=spans[w.period][0].isoformat(),
                                      end=spans[w.period][1].isoformat(), basis=w.basis) for w in windows],
               horizon=_HORIZON, note="Причина указана в строке XLSX; это не подтверждение дефекта. "
               "Рубли — обратная логистика после связанных корректировок, не сумма возврата покупателю. "
               "Для сравнения берём начисления только за первые 7 дней после возврата.")
    ordered_spans = list(spans.values())
    equal_windows = len(ordered_spans) == 2 and (ordered_spans[0][1] - ordered_spans[0][0]
                                                  == ordered_spans[1][1] - ordered_spans[1][0])
    monthly = len(periods) == 2 and all("/" not in p for p in periods)
    ranking = []
    for sku, entries in facts.items():
        groups = defaultdict(list)
        for event in entries.values():
            groups[event.reason.key if event.reason else None].append(event)
        scope_ok = comparable and sku not in blocked and None not in blocked
        all_tagged = None not in groups
        # A missing date for any return of this SKU leaves its assignment to a
        # mature observation window unresolved, even if another cause is tagged.
        mature = scope_ok and all_tagged and all(
            e.day and e.period in spans and spans[e.period][0] <= e.day
            and e.day + timedelta(days=_HORIZON-1) <= spans[e.period][1]
            for e in entries.values()
        )
        for key, events in groups.items():
            refs = list(dict.fromkeys([ref for e in events for ref in (e.ref, e.reason.ref if e.reason else e.ref)] +
                                      [x.ref for e in events for x in costs[sku, e.identity]]))
            sales = defaultdict(set)
            for event in events:
                sales[event.period].add(event.cohort)
            recurring = bool(key and scope_ok and any(sales[a] and sales[b] and len(sales[a] | sales[b]) >= 2
                                                     for a, b in zip(periods, periods[1:])))
            charges = [(e, costs[sku, e.identity]) for e in events]
            joined = scope_ok and all(items and sum((x.amount for x in items), Z) >= Z for _, items in charges)
            total = sum((x.amount for _, items in charges for x in items), Z)
            row = dict(sku=sku, reason=_label(key), known=bool(key), count=len(events), recurring=recurring, refs=refs,
                       action=action)
            if joined:
                row["cost"] = money(total)
            if key and events:
                row["action"] = ("Сверьте указанную причину в XLSX по разным продажам: " if recurring else
                                 "Сверьте указанную причину в XLSX: ") + "; ".join(
                    dict.fromkeys(e.reason.ref for e in events if e.reason)) + "."
            fixed_monthly = monthly and mature and all(event.day.day <= 22 for event in events)
            if key and mature and (equal_windows or fixed_monthly) and joined and all(
                x.day and x.booked in spans and spans[x.booked][0] <= x.day <= spans[x.booked][1] and x.day >= e.day
                for e, items in charges for x in items
            ):
                first_seven = defaultdict(lambda: [0, Z])
                observed = defaultdict(list)
                horizon_ok = True
                for event, items in charges:
                    in_horizon = [x.amount for x in items if x.day < event.day + timedelta(days=_HORIZON)]
                    if not in_horizon or sum(in_horizon, Z) < Z:
                        horizon_ok = False
                        break
                    first_seven[event.period][0] += 1
                    first_seven[event.period][1] += sum(in_horizon, Z)
                    observed[event.period].append((event, [x for x in items if x.day < event.day+timedelta(days=_HORIZON)]))
                if horizon_ok:
                    def point(period):
                        events = observed[period]
                        evidence = sorted((e.identity, e.cohort, e.day.isoformat(), str(e.refund),
                                           sorted((x.booked, x.day.isoformat(), str(x.amount)) for x in linked))
                                          for e, linked in events)
                        # Version the economic proof, not a zip filename or upload order.
                        # Only the digest leaves this module; raw order/return IDs stay private.
                        version = sha256(json.dumps([period, sku, key, evidence],ensure_ascii=False).encode()).hexdigest()
                        sources = list(dict.fromkeys(ref for e, linked in events
                                                     for ref in (e.reason.ref, *(x.ref for x in linked))))
                        booked = [x.amount for _, linked in events for x in linked]
                        debit_refs = list(dict.fromkeys(x.ref for _, items in events for x in items if x.amount > Z))
                        credit_refs = list(dict.fromkeys(x.ref for _, items in events for x in items if x.amount < Z))
                        return dict(period=period, count=first_seven[period][0], cost=money(first_seven[period][1]),
                                    debits=money(sum((v for v in booked if v > Z), Z)),
                                    credits=money(-sum((v for v in booked if v < Z), Z)),
                                    debitRefs=debit_refs, creditRefs=credit_refs,
                                    version=version, refs=sources)
                    points = [point(p) for p in periods]
                    if equal_windows:
                        row["series"] = points
                    if fixed_monthly or (equal_windows and not monthly):
                        row["measureSeries"] = points
            ranking.append((not joined, -total if joined else Z, sku, row["reason"], row))
    out["rows"] = [row for *_, row in sorted(ranking, key=lambda entry: entry[:-1])]
    return out

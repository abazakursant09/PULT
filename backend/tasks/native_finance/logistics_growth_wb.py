"""Project the selected WB weekly delivery comparison, without reading XLSX."""

from collections import Counter
from datetime import date

from .wb_evidence import _DELIVERY, _cents, _delivery_drivers, _summary_refs, _validate


_UPLOAD = "Выберите две соседние закрытые недели одного кабинета WB с суммами доставки в сводке."
_SUMMARY = "Вся стоимость доставки по выбранным недельным сводкам WB, не сумма по SKU и не итог удержаний."
_NO_SPLIT = "Прямая, обратная доставка и операции без подтверждённого направления не разделены."


def _rubles(cents):
    rubles, kopecks = divmod(abs(cents), 100)
    integer = f"{rubles:,}".replace(",", " ")
    return f"{'−' if cents < 0 else ''}{integer},{kopecks:02d} ₽"


def _span(line):
    return "–".join(f"{date.fromisoformat(line[key]):%d.%m.%Y}" for key in ("start", "end"))


def _reconciled(check, row, line, cents):
    return (check["status"] == "balanced"
            and check["period"] == f"{line['start']}/{line['end']}"
            and check["kind"] == line["kind"] and check["summaryRow"] == row
            and _cents(check["expected"]) == _cents(check["actual"]) == cents
            and _cents(check["residual"]) == 0)


def wb_logistics_growth(controls, delivery_with_locations=(), *, summary_owner_confirmed=False) -> dict:
    """Use `_wb`'s complete selected summary set and its `delivery_controls` results.

    `summary_owner_confirmed` is the caller's independent summary-owner check;
    it never attests detail ownership. Checks are optional and cannot change
    statement amounts. Native controls do not retain amounts by direction.
    """
    pair = _validate(controls, summary_owner_confirmed)
    out = dict(period=None, note=_SUMMARY, emptyAction=_UPLOAD, rows=[])
    if pair is None:
        return out
    before, after, documents, explicit_shop = pair
    ends = {line["start"]: line["end"] for _, line, _, _ in documents.values()}
    if date.fromisoformat(ends[after]) >= date.today():
        return out

    checks = tuple(delivery_with_locations)
    occurrences = Counter(check["document"] for check in checks)
    by_doc = {check["document"]: check for check in checks}
    totals = {before: 0, after: 0}
    missing = []
    for doc, (row, line, _, costs) in sorted(documents.items(), key=lambda item: (item[1][1]["start"], item[0])):
        cents = _cents(costs.get(_DELIVERY))
        if cents is None or cents < 0:
            return out
        totals[line["start"]] += cents
        source = f"№ {doc} · {line['kind']} · {_span(line)}"
        if not (explicit_shop and occurrences[doc] == 1 and _reconciled(by_doc[doc], row, line, cents)):
            missing.append(source)

    period = " → ".join(_span(dict(start=start, end=ends[start])) for start in (before, after))
    if missing:
        action = ("Проверьте детализации WB: " + "; ".join(missing)
                  + ". Сверьте прямую и обратную доставку и сторно по каждому отчёту отдельно.")
        note = "Не все детализации сверены; причины изменения не подтверждены."
    else:
        action = "Проверьте виды начислений и сторно в сверенных детализациях WB."
        note = "Детализации сверены со сводкой по каждому документу; повторно не прибавлены."

    total_row = dict(label="Стоимость доставки по сводке WB", before=_rubles(totals[before]),
                     after=_rubles(totals[after]), refs=_summary_refs(documents, f"«{_DELIVERY}»"), action=action)
    if not missing and (drivers := _delivery_drivers(checks, documents, before, after, period)):
        total_row["refs"] += drivers["parts"][0]["refs"]
        total_row.update(countBefore=sum(by_doc[doc]["locations"][2] for doc in controls[before]),
                         countAfter=sum(by_doc[doc]["locations"][2] for doc in controls[after]),
                         unit="операции доставки", note="Учтённые операции не равны посылкам.")

    return dict(period=period, note=f"{_SUMMARY} {note} {_NO_SPLIT}", emptyAction=action, rows=[total_row])

"""Project the selected WB weekly delivery comparison, without reading XLSX."""

from collections import Counter
from datetime import date

from .wb_evidence import _DELIVERY, _cents, _delivery_drivers, _summary_refs, _validate


_UPLOAD = "Выберите две соседние закрытые недели одного кабинета WB с суммами доставки в сводке."
_SUMMARY = "Вся стоимость доставки по выбранным недельным сводкам WB, не сумма по SKU и не итог удержаний."
_NO_SPLIT = "Прямая, обратная доставка и операции без подтверждённого направления не разделены."
_DIRECTION_ACTIONS = {
    "forward": ("Прямая доставка", "Сверьте начисления «к клиенту при продаже» по указанным строкам за обе недели."),
    "reverse": ("Обратная доставка", "Сверьте начисления «от клиента при возврате» по указанным строкам за обе недели. Не прибавляйте к ним удержание за сам возврат товара."),
    "unknown": ("Операции без подтверждённого направления", "Проверьте поле «Виды логистики, штрафов и корректировок» по указанным строкам. Без однозначной отметки не относите расходы к возвратам."),
}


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


def _direction_rows(checks, documents, before, after, totals, summary_refs):
    amounts = {week: dict.fromkeys(_DIRECTION_ACTIONS, 0) for week in (before, after)}
    counts = {week: dict.fromkeys(_DIRECTION_ACTIONS, 0) for week in (before, after)}
    refs = {key: [] for key in _DIRECTION_ACTIONS}
    for doc, (_, line, _, _) in sorted(documents.items(),key=lambda item: (item[1][1]['start'],item[0])):
        check = checks[doc]
        buckets = check.get('deliveryDirections')
        if not buckets or buckets.keys() != _DIRECTION_ACTIONS.keys():
            return None
        sheet = check['locations'][0]
        for key, part in buckets.items():
            amounts[line['start']][key] += part['cents']
            counts[line['start']][key] += part['count']
            if part['count']:
                lines = ', '.join(map(str, part['rows']))
                more = part['count'] - len(part['rows'])
                refs[key].append(f"Детализация WB № {doc} · {_span(line)} · лист {sheet} · строки {lines}"
                                 + (f" и ещё {more}" if more else ''))
    if any(sum(amounts[week].values()) != totals[week] for week in (before, after)):
        return None
    if not refs['forward'] and not refs['reverse']:
        return None
    rows = []
    for key, (label, action) in _DIRECTION_ACTIONS.items():
        evidence = refs[key]
        row = dict(label=label, before=_rubles(amounts[before][key]), after=_rubles(amounts[after][key]),
                         refs=evidence or summary_refs, action=action,
                         note=("Направление не следует из строки; сумма входит в общий итог доставки."
                               if key == 'unknown' and evidence else
                               "В сверенных детализациях обеих недель нет строк этой категории."
                               if not evidence else "Сумма из сверенных строк доставки."))
        if key != 'unknown' and counts[before][key] and counts[after][key] and all(
            sum(checks[doc]['deliveryDirections'][part]['count'] for part in _DIRECTION_ACTIONS)
            == checks[doc]['locations'][2] for doc in documents
        ):
            row.update(countBefore=counts[before][key], countAfter=counts[after][key],
                       unit="однотипные операции доставки")
        rows.append(row)
    return rows


def wb_logistics_growth(controls, delivery_with_locations=(), *, summary_owner_confirmed=False) -> dict:
    """Use `_wb`'s complete selected summary set and its `delivery_controls` results.

    `summary_owner_confirmed` is the caller's independent summary-owner check;
    it never attests detail ownership. Checks are optional and cannot change
    statement amounts. Direction subtotals require every selected detail to reconcile.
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

    summary_refs = _summary_refs(documents, f"«{_DELIVERY}»")
    total_row = dict(label="Стоимость доставки по сводке WB", before=_rubles(totals[before]),
                     after=_rubles(totals[after]), refs=summary_refs, action=action)
    if not missing and (drivers := _delivery_drivers(checks, documents, before, after, period)):
        total_row["refs"] = summary_refs + drivers["parts"][0]["refs"]
        total_row.update(countBefore=sum(by_doc[doc]["locations"][2] for doc in controls[before]),
                         countAfter=sum(by_doc[doc]["locations"][2] for doc in controls[after]),
                         unit="операции доставки", note="Учтённые операции не равны посылкам.")

    if not missing and (rows := _direction_rows(by_doc, documents, before, after, totals, summary_refs)):
        return dict(period=period, total=total_row, rows=rows, emptyAction=action,
                    note=f"{_SUMMARY} {note} Три части вместе равны итогу: прибавлять их к итогу не нужно.")
    return dict(period=period, note=f"{_SUMMARY} {note} {_NO_SPLIT}", emptyAction=action, rows=[total_row])
